// seed:onchain — 온체인 시드 (onchain_program §8.2): Config → register_creator → 가게 B 금고 50,000
//   bun run seed:onchain [-- --cluster devnet] [--dry-run]
// 여러 번 돌려도 같은 결과. `Config.authority != platform`이면 종료 코드 3 (init_config 선점, §7).
// 가게 A의 100,000 예치는 하지 않는다 (시연 1에서 화면으로 한다).
import { PublicKey } from "@solana/web3.js";
import { AD_FEE_BPS, CREATOR_BPS, MERCHANT_B_VAULT_TARGET, POINT_BPS } from "../shared/constants";
import { loadKey, redactRpc, writeDeployment } from "../shared/env";
import { configPda, creatorPda, creatorTokenPda, pointReservePda, vaultPda, vaultTokenPda, paymentAta } from "../shared/pda";
import { tokenBalance } from "../shared/token2022";
import {
  buildDepositInstruction,
  buildInitConfigInstruction,
  buildRegisterCreatorInstruction,
} from "../shared/tx";
import { bootstrap, done, parseArgs, requireDeployment, run, send, skip, StateMismatchError } from "./lib";

async function main() {
  const ctx = await bootstrap(parseArgs());
  const { env, connection, program } = ctx;
  const d = requireDeployment(ctx, "seed:onchain");
  if (!d.payment_mint) throw new StateMismatchError("배치 파일에 payment_mint가 없다 — seed:token을 먼저 돌린다");
  console.log(`클러스터 ${env.cluster} · RPC ${redactRpc(env.rpcUrl)} · 프로그램 ${program.programId.toBase58()}`);

  const platform = loadKey(env, "platform");
  const merchantB = loadKey(env, "merchant_b");
  const creatorWallet = new PublicKey(d.creators[0].wallet);
  const mint = new PublicKey(d.payment_mint);
  const platformAta = paymentAta(platform.publicKey, mint);

  // 프로그램이 배포되어 있는가
  const progInfo = await connection.getAccountInfo(program.programId);
  if (!progInfo?.executable) {
    throw new StateMismatchError(`프로그램 ${program.programId.toBase58()}가 ${env.cluster}에 배포되어 있지 않다 — program:deploy를 먼저 한다`);
  }

  const [configAddr] = configPda(program.programId);
  const [reserveAddr] = pointReservePda(program.programId);

  // ① Config
  const cfg = await program.account.config.fetchNullable(configAddr);
  if (!cfg) {
    await send(
      ctx,
      "init_config(1000, 4000, 2000)",
      [
        await buildInitConfigInstruction({
          program,
          authority: platform.publicKey,
          paymentMint: mint,
          platformToken: platformAta,
          adFeeBps: AD_FEE_BPS,
          creatorBps: CREATOR_BPS,
          pointBps: POINT_BPS,
          pointReserveToken: reserveAddr,
        }),
      ],
      [platform],
    );
  } else {
    const problems: string[] = [];
    if (!cfg.authority.equals(platform.publicKey)) problems.push(`authority=${cfg.authority.toBase58()} (platform이 아니다 — 다른 키가 init_config를 먼저 불렀다)`);
    if (!cfg.paymentMint.equals(mint)) problems.push(`payment_mint=${cfg.paymentMint.toBase58()}`);
    if (!cfg.platformToken.equals(platformAta)) problems.push(`platform_token=${cfg.platformToken.toBase58()}`);
    if (cfg.adFeeBps !== AD_FEE_BPS || cfg.creatorBps !== CREATOR_BPS || cfg.pointBps !== POINT_BPS) {
      problems.push(`비율 ${cfg.adFeeBps}/${cfg.creatorBps}/${cfg.pointBps}`);
    }
    if (problems.length) throw new StateMismatchError(`Config가 기대와 다르다: ${problems.join("; ")}`);
    skip("Config", configAddr.toBase58());
  }

  // ② CreatorEscrow
  const [escrowAddr] = creatorPda(creatorWallet, program.programId);
  const [escrowTokenAddr] = creatorTokenPda(creatorWallet, program.programId);
  if (!(await program.account.creatorEscrow.fetchNullable(escrowAddr))) {
    await send(
      ctx,
      `register_creator(${creatorWallet.toBase58().slice(0, 8)}…)`,
      [await buildRegisterCreatorInstruction({ program, authority: platform.publicKey, creator: creatorWallet, paymentMint: mint })],
      [platform],
    );
  } else {
    skip("CreatorEscrow", escrowAddr.toBase58());
  }

  // ③ 가게 B 금고 50,000
  const [vaultTokenB] = vaultTokenPda(merchantB.publicKey, program.programId);
  const balB = await tokenBalance(connection, vaultTokenB);
  const target = BigInt(MERCHANT_B_VAULT_TARGET);
  if (balB < target) {
    const need = target - balB;
    await send(
      ctx,
      `deposit(${need}) 가게 B`,
      [await buildDepositInstruction({ program, merchant: merchantB.publicKey, amount: need, config: { paymentMint: mint } })],
      [merchantB],
    );
  } else {
    skip("가게 B 금고", `${vaultTokenB.toBase58()} 잔액 ${balB}`);
  }

  // ④ 검증
  if (!ctx.args.dryRun) {
    const cfg2 = await program.account.config.fetch(configAddr);
    const escrow = await program.account.creatorEscrow.fetch(escrowAddr);
    const balB2 = await tokenBalance(connection, vaultTokenB);
    if (!cfg2.authority.equals(platform.publicKey)) throw new StateMismatchError("Config.authority 검증 실패");
    if (!escrow.creator.equals(creatorWallet)) throw new StateMismatchError("CreatorEscrow.creator 검증 실패");
    if (balB2 < target) throw new StateMismatchError(`가게 B 금고 잔액 ${balB2} < ${target}`);
    console.log(`\nConfig ${configAddr.toBase58()}`);
    console.log(`  authority ${cfg2.authority.toBase58()}`);
    console.log(`  비율 ad_fee ${cfg2.adFeeBps} / creator ${cfg2.creatorBps} / point ${cfg2.pointBps} bps`);
    console.log(`  point_reserve_token ${cfg2.pointReserveToken.toBase58()}`);
    console.log(`CreatorEscrow ${escrowAddr.toBase58()} (정산 대기 ${escrow.pendingAmount})`);
    console.log(`가게 B 금고 잔액 ${balB2}`);

    // 배치 파일
    const merchants = d.merchants.map((m) => {
      const w = new PublicKey(m.wallet);
      return { ...m, vault: vaultPda(w, program.programId)[0].toBase58(), vault_token: vaultTokenPda(w, program.programId)[0].toBase58() };
    });
    writeDeployment(env, {
      ...d,
      program_id: program.programId.toBase58(),
      config: configAddr.toBase58(),
      point_reserve_token: reserveAddr.toBase58(),
      creators: d.creators.map((c, i) =>
        i === 0 ? { ...c, escrow: escrowAddr.toBase58(), escrow_token: escrowTokenAddr.toBase58() } : c,
      ),
      merchants,
      seeded_at: d.seeded_at ?? Math.floor(Date.now() / 1000),
      updated_at: Math.floor(Date.now() / 1000),
    });
    done("배치 파일", env.deploymentFile);
  }
}

run(main);
