// demo:reset — 촬영 다시 하기 (onchain_program §8.3, ADR-013 #9)
//   bun run demo:reset -- --db-only                          # cast_epoch +1 (온체인은 그대로)
//   bun run demo:reset -- --new-cast --cluster devnet        # 새 출연진 (가게 A·관광객 2·제작자 키 교체)
//   bun run demo:reset -- --print-import tourist_1           # Phantom 가져오기용 비밀키를 터미널에만 출력
// 프로그램에 리셋 명령이 없으므로 "처음 상태를 새 주소에서 다시 만든다". 모드 인자가 없으면 아무것도 하지 않는다.
import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import { SEED_TARGETS } from "../shared/constants";
import { keypairPath, loadKey, saveKeypair, WrongClusterError, writeDeployment } from "../shared/env";
import { creatorPda, creatorTokenPda, paymentAta, vaultPda, vaultTokenPda } from "../shared/pda";
import { createAtaIdempotentInstruction, mintToInstruction, tokenBalance } from "../shared/token2022";
import { buildRegisterCreatorInstruction } from "../shared/tx";
import {
  base58Encode,
  bootstrap,
  done,
  InsufficientFundsError,
  parseArgs,
  requireDeployment,
  run,
  send,
  sol,
  StateMismatchError,
  transferSol,
  UsageError,
} from "./lib";

const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);

async function main() {
  const args = parseArgs();

  if (args.printImport && !args.dbOnly && !args.newCast) {
    const kp = loadKey((await bootstrap(args)).env, args.printImport);
    console.log(`${args.printImport} 공개키 ${kp.publicKey.toBase58()}`);
    console.log(`Phantom 가져오기용 비밀키(base58) — 터미널에만 보인다. 파일·로그·커밋에 남기지 않는다:`);
    console.log(base58Encode(kp.secretKey));
    return;
  }
  if (!args.dbOnly && !args.newCast) {
    throw new UsageError("모드가 없다: --db-only 또는 --new-cast --cluster devnet (또는 --print-import <이름>)");
  }

  const ctx = await bootstrap(args);
  const { env, connection, program } = ctx;
  const d = requireDeployment(ctx, "demo:reset");

  if (args.dbOnly) {
    d.cast_epoch += 1;
    d.updated_at = Math.floor(Date.now() / 1000);
    if (!args.dryRun) writeDeployment(env, d);
    done("cast_epoch", `${d.cast_epoch - 1} → ${d.cast_epoch} (웹 서버를 다시 켜면 DB가 다시 시드된다)`);
    return;
  }

  // ── --new-cast: devnet을 명시했을 때만 (localnet은 Surfpool을 다시 켜면 된다) ──
  const allowLocal = process.env.ALLOW_NEW_CAST_LOCALNET === "true"; // 테스트용 우회 (문서화 안 된 스위치)
  if (!allowLocal && !(args.cluster === "devnet" && env.cluster === "devnet")) {
    throw new WrongClusterError("--new-cast는 --cluster devnet을 명시해야 한다 (localnet은 Surfpool을 다시 켜면 처음 상태다)");
  }
  if (!d.payment_mint || !d.config) throw new StateMismatchError("1·2번(seed:token, seed:onchain)이 끝나지 않았다");

  const platform = loadKey(env, "platform");
  const mint = new PublicKey(d.payment_mint);
  const recast = ["merchant_a", "tourist_1", "tourist_2"] as const;

  // 1) 옛 지갑의 남은 SOL을 platform으로 되돌린다 (옛 키로 서명, 수수료는 옛 지갑)
  for (const n of recast) {
    const old = loadKey(env, n);
    const lamports = await connection.getBalance(old.publicKey, "confirmed");
    if (lamports > 5_000) {
      await send(ctx, `${n} 남은 SOL ${sol(lamports - 5_000)} 회수`, [transferSol(old.publicKey, platform.publicKey, lamports - 5_000)], [old]);
    }
  }

  // 2) 키 교체: 옛 키는 archive로
  const archiveDir = path.join(env.keysDir, "archive", stamp());
  const names = ["merchant_a", "tourist_1", "tourist_2", "creator"] as const;
  const fresh: Record<(typeof names)[number], Keypair> = {
    merchant_a: Keypair.generate(),
    tourist_1: Keypair.generate(),
    tourist_2: Keypair.generate(),
    creator: Keypair.generate(),
  };
  if (!args.dryRun) {
    fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
    for (const n of names) {
      const file = keypairPath(env, n);
      if (fs.existsSync(file)) fs.renameSync(file, path.join(archiveDir, `${n}.json`));
      saveKeypair(file, fresh[n]);
    }
    done("키 교체", `옛 키 → ${path.relative(env.repoRoot, archiveDir)}/`);
  }

  // 필요 SOL 확인 (새 지갑 SOL + ATA 3개 + register_creator + 수수료)
  const ataRent = await connection.getMinimumBalanceForRentExemption(170);
  const need =
    Math.round((SEED_TARGETS.merchant_a.sol + SEED_TARGETS.tourist_1.sol + SEED_TARGETS.tourist_2.sol) * 1e9) +
    3 * ataRent + 5_000_000 + 4_000_000; // register_creator Rent 여유 포함
  const have = await connection.getBalance(platform.publicKey, "confirmed");
  if (have < need) throw new InsufficientFundsError(`platform SOL ${sol(have)} < 필요 약 ${sol(need)}`);

  // 3·4) 새 지갑 SOL + ATA + 토큰 (지갑마다 한 거래)
  const targets: [(typeof recast)[number], number, number][] = [
    ["merchant_a", SEED_TARGETS.merchant_a.sol, SEED_TARGETS.merchant_a.token],
    ["tourist_1", SEED_TARGETS.tourist_1.sol, SEED_TARGETS.tourist_1.token],
    ["tourist_2", SEED_TARGETS.tourist_2.sol, SEED_TARGETS.tourist_2.token],
  ];
  for (const [n, solTarget, tokens] of targets) {
    const w = fresh[n].publicKey;
    await send(
      ctx,
      `${n} 새 지갑 SOL ${solTarget} + ATA + 토큰 ${tokens}`,
      [
        transferSol(platform.publicKey, w, Math.round(solTarget * 1e9)),
        createAtaIdempotentInstruction({ payer: platform.publicKey, owner: w, mint }),
        mintToInstruction({ mint, destination: paymentAta(w, mint), authority: platform.publicKey, amount: BigInt(tokens) }),
      ],
      [platform],
    );
  }

  // 5) 새 제작자 등록
  await send(
    ctx,
    "register_creator(새 제작자)",
    [await buildRegisterCreatorInstruction({ program, authority: platform.publicKey, creator: fresh.creator.publicKey, paymentMint: mint })],
    [platform],
  );

  // 6) 플랫폼 몫 기준값
  const baseline = args.dryRun ? 0n : await tokenBalance(connection, paymentAta(platform.publicKey, mint));

  // 7) 배치 파일
  const pid = program.programId;
  const w = (n: (typeof names)[number]) => fresh[n].publicKey;
  d.merchants = d.merchants.map((m) =>
    m.key === "merchant_a"
      ? {
          ...m,
          wallet: w("merchant_a").toBase58(),
          receive_token_account: paymentAta(w("merchant_a"), mint).toBase58(),
          vault: vaultPda(w("merchant_a"), pid)[0].toBase58(),
          vault_token: vaultTokenPda(w("merchant_a"), pid)[0].toBase58(),
        }
      : m,
  );
  d.tourists = d.tourists.map((t) =>
    t.key === "tourist_1" || t.key === "tourist_2"
      ? { ...t, wallet: w(t.key).toBase58(), token_account: paymentAta(w(t.key), mint).toBase58() }
      : t,
  );
  d.creators = d.creators.map((c) =>
    c.key === "creator"
      ? { ...c, wallet: w("creator").toBase58(), escrow: creatorPda(w("creator"), pid)[0].toBase58(), escrow_token: creatorTokenPda(w("creator"), pid)[0].toBase58() }
      : c,
  );
  d.cast_epoch += 1;
  d.platform_baseline = Number(baseline);
  d.updated_at = Math.floor(Date.now() / 1000);
  if (!args.dryRun) writeDeployment(env, d);

  // 8) 다음 할 일
  console.log("\n새 출연진 준비 완료.");
  console.log(`  cast_epoch ${d.cast_epoch}, platform_baseline ${d.platform_baseline}`);
  for (const n of names) console.log(`  ${n.padEnd(11)} ${w(n).toBase58()}`);
  console.log("다음 할 일:");
  console.log("  1. 웹 서버 다시 켜기 (cast_epoch가 바뀌어 DB를 다시 시드한다)");
  console.log("  2. Phantom에 새 tourist_1 키 가져오기: bun run demo:reset -- --print-import tourist_1");
  console.log("  3. 배치 파일(deployments/devnet.json)을 커밋하고 지휘자에게 .keys/ 복사(archive/ 포함)를 요청한다");
}

run(main);
