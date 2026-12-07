// seed:token — 결제 토큰(Token-2022, decimals 0) 발행과 분배 (onchain_program §8.1)
//   bun run seed:token [-- --cluster devnet] [--dry-run]
// 여러 번 돌려도 같은 결과: 이미 있는 민트·ATA는 건너뛰고, 잔액이 처음 상태가 아니어도 다시 발행하지 않는다.
import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import { SEED_TARGETS, TOKEN_2022_PROGRAM_ID } from "../shared/constants";
import {
  type Deployment,
  keypairPath,
  loadKey,
  loadKeypairFile,
  readDeployment,
  redactRpc,
  saveKeypair,
  writeDeployment,
} from "../shared/env";
import { paymentAta } from "../shared/pda";
import {
  createAtaIdempotentInstruction,
  createMintInstructions,
  MINT_SIZE,
  mintToInstruction,
  readMint,
  tokenBalance,
} from "../shared/token2022";
import {
  bootstrap,
  done,
  InsufficientFundsError,
  parseArgs,
  run,
  send,
  skip,
  sol,
  StateMismatchError,
  transferSol,
} from "./lib";

const WALLETS = ["platform", "merchant_a", "merchant_b", "tourist_1", "tourist_2"] as const;
type WalletName = (typeof WALLETS)[number];

async function main() {
  const ctx = await bootstrap(parseArgs());
  const { env, connection } = ctx;
  console.log(`클러스터 ${env.cluster} · RPC ${redactRpc(env.rpcUrl)}`);

  const keys = Object.fromEntries(WALLETS.map((n) => [n, loadKey(env, n)])) as Record<WalletName, Keypair>;
  const platform = keys.platform;
  const existing = readDeployment(env);

  // ── 배치 파일과 .keys가 어긋나면 아무것도 보내지 않고 종료 코드 3 (devnet) ──
  if (existing && env.cluster === "devnet") {
    const mismatch: string[] = [];
    const chk = (label: string, wallet: string | undefined, name: string) => {
      if (wallet && wallet !== loadKey(env, name).publicKey.toBase58()) mismatch.push(`${label}(${name})`);
    };
    chk("platform", existing.platform?.wallet, "platform");
    existing.merchants.forEach((m) => chk(m.id, m.wallet, m.key));
    existing.tourists.forEach((t) => chk(t.id, t.wallet, t.key));
    existing.creators.forEach((c) => chk(c.id, c.wallet, c.key));
    if (mismatch.length) {
      throw new StateMismatchError(
        `배치 파일의 지갑 주소가 .keys와 다르다: ${mismatch.join(", ")} — 다른 작업대의 .keys가 옛것이다. 메인 폴더 .keys를 새로 복사한다`,
      );
    }
  }

  // ── 민트 주소 결정: 배치 파일 우선 → .keys/payment_mint.json → 새로 만들기 ──
  let mintKp: Keypair | null = null;
  let mint: PublicKey;
  if (existing?.payment_mint) {
    mint = new PublicKey(existing.payment_mint);
    if (env.cluster === "devnet" && !(await connection.getAccountInfo(mint))) {
      throw new StateMismatchError(`배치 파일의 payment_mint ${mint.toBase58()}가 devnet에 없다`);
    }
  } else {
    const file = keypairPath(env, "payment_mint");
    if (fs.existsSync(file)) mintKp = loadKeypairFile(file);
    else {
      mintKp = Keypair.generate();
      if (!ctx.args.dryRun) saveKeypair(file, mintKp);
    }
    mint = mintKp.publicKey;
  }
  if (!mintKp && !(await connection.getAccountInfo(mint))) {
    // localnet을 다시 켰다: 배치 파일은 있는데 체인이 비었다 → 같은 키페어로 다시 만든다
    const file = keypairPath(env, "payment_mint");
    if (!fs.existsSync(file)) throw new StateMismatchError("민트가 체인에 없고 .keys/payment_mint.json도 없다");
    mintKp = loadKeypairFile(file);
    if (mintKp.publicKey.toBase58() !== mint.toBase58()) {
      throw new StateMismatchError("배치 파일의 payment_mint와 .keys/payment_mint.json이 다르다");
    }
  }

  // ── 플랫폼 SOL 확인 ──
  let platformLamports = await connection.getBalance(platform.publicKey, "confirmed");
  if (env.cluster === "localnet" && platformLamports < 2.5e9 && !ctx.args.dryRun) {
    const sig = await connection.requestAirdrop(platform.publicKey, 10e9);
    await connection.confirmTransaction(sig, "confirmed");
    platformLamports = await connection.getBalance(platform.publicKey, "confirmed");
  }

  // 필요한 SOL 어림 (민트·ATA Rent + 지갑 SOL 보충 + 수수료 여유)
  const ataRent = await connection.getMinimumBalanceForRentExemption(170);
  const mintRent = await connection.getMinimumBalanceForRentExemption(MINT_SIZE);
  let need = 0;
  const mintOnChain = await readMint(connection, mint);
  if (!mintOnChain) need += mintRent;
  const missingAtas: WalletName[] = [];
  for (const n of WALLETS) {
    if (!(await connection.getAccountInfo(paymentAta(keys[n].publicKey, mint)))) {
      missingAtas.push(n);
      need += ataRent;
    }
  }
  const topUps: { name: WalletName; lamports: number }[] = [];
  for (const n of WALLETS) {
    if (n === "platform") continue;
    const target = Math.round(SEED_TARGETS[n].sol * 1e9);
    const have = await connection.getBalance(keys[n].publicKey, "confirmed");
    if (have < target) {
      topUps.push({ name: n, lamports: target - have });
      need += target - have;
    }
  }
  need += 5_000 * (2 + WALLETS.length * 2); // 수수료 여유
  if (platformLamports < need) {
    throw new InsufficientFundsError(
      `platform SOL ${sol(platformLamports)} < 필요 약 ${sol(need)} (모자란 ${sol(need - platformLamports)} SOL). devnet이면 faucet으로 채운다`,
    );
  }
  if (env.cluster === "devnet" && platformLamports < 2.5e9) {
    console.warn(`주의: platform SOL ${sol(platformLamports)} < 권장 2.5 SOL (프로그램 배포·재배포용, Q-31)`);
  }

  // ── ① 민트 ──
  if (mintOnChain) {
    if (!mintOnChain.programOwner.equals(TOKEN_2022_PROGRAM_ID)) throw new StateMismatchError("민트의 소유 프로그램이 Token-2022가 아니다");
    if (mintOnChain.decimals !== 0) throw new StateMismatchError(`민트 decimals=${mintOnChain.decimals} (0이어야 한다)`);
    if (!mintOnChain.mintAuthority?.equals(platform.publicKey)) throw new StateMismatchError("민트의 mint authority가 platform이 아니다");
    skip("민트", mint.toBase58());
  } else {
    if (!mintKp) throw new StateMismatchError("민트 키페어가 없다");
    await send(
      ctx,
      `민트 생성 ${mint.toBase58()}`,
      createMintInstructions({ payer: platform.publicKey, mint, decimals: 0, mintAuthority: platform.publicKey, lamports: mintRent }),
      [platform, mintKp],
    );
  }

  // ── ② ATA + ④ 토큰 분배 (지갑마다 한 거래, ATA를 이번에 새로 만든 지갑에만 발행) ──
  for (const n of WALLETS) {
    const wallet = keys[n].publicKey;
    const ata = paymentAta(wallet, mint);
    const isNew = missingAtas.includes(n);
    const amount = BigInt(SEED_TARGETS[n].token);
    if (!isNew) {
      skip(`${n} ATA`, `${ata.toBase58()} 잔액 ${ctx.args.dryRun ? "?" : await tokenBalance(connection, ata)}`);
      continue;
    }
    const ixs = [createAtaIdempotentInstruction({ payer: platform.publicKey, owner: wallet, mint })];
    if (amount > 0n) ixs.push(mintToInstruction({ mint, destination: ata, authority: platform.publicKey, amount }));
    await send(ctx, `${n} ATA 생성${amount > 0n ? ` + ${amount} 발행` : ""}`, ixs, [platform]);
  }

  // ── ③ SOL 보충 ──
  for (const t of topUps) {
    await send(ctx, `${t.name} SOL ${sol(t.lamports)} 보충`, [transferSol(platform.publicKey, keys[t.name].publicKey, t.lamports)], [platform]);
  }

  // ── 배치 파일 ──
  const now = Math.floor(Date.now() / 1000);
  const prev: Deployment | null = existing;
  const prevMerchant = (key: string) => prev?.merchants.find((m) => m.key === key);
  const merchantEntry = (id: string, key: "merchant_a" | "merchant_b") => ({
    ...(prevMerchant(key)?.wallet === keys[key].publicKey.toBase58() ? prevMerchant(key) : {}),
    id,
    key,
    wallet: keys[key].publicKey.toBase58(),
    receive_token_account: paymentAta(keys[key].publicKey, mint).toBase58(),
  });
  const deployment: Deployment = {
    ...(prev ?? {}),
    cluster: env.cluster,
    token_program: TOKEN_2022_PROGRAM_ID.toBase58(),
    payment_mint: mint.toBase58(),
    platform: { wallet: platform.publicKey.toBase58(), token_account: paymentAta(platform.publicKey, mint).toBase58() },
    // 제작자 지갑은 항상 .keys 기준. 같은 지갑일 때만 2번이 채운 escrow 주소를 이어 쓴다
    creators: [
      {
        ...(prev?.creators?.[0]?.wallet === loadKey(env, "creator").publicKey.toBase58() ? prev.creators[0] : {}),
        id: "creator-1",
        key: "creator",
        wallet: loadKey(env, "creator").publicKey.toBase58(),
      },
    ],
    merchants: [merchantEntry("merchant-a", "merchant_a"), merchantEntry("merchant-b", "merchant_b")],
    tourists: [
      { id: "tourist-1", key: "tourist_1", wallet: keys.tourist_1.publicKey.toBase58(), token_account: paymentAta(keys.tourist_1.publicKey, mint).toBase58() },
      { id: "tourist-2", key: "tourist_2", wallet: keys.tourist_2.publicKey.toBase58(), token_account: paymentAta(keys.tourist_2.publicKey, mint).toBase58() },
    ],
    cast_epoch: prev?.cast_epoch ?? 0,
    platform_baseline: prev?.platform_baseline ?? 0,
    updated_at: now,
  };
  if (!ctx.args.dryRun) {
    writeDeployment(env, deployment);
    console.log(`배치 파일: ${path.relative(env.repoRoot, env.deploymentFile)}`);
  }

  // ── 화면 ──
  console.log(`\n민트 ${mint.toBase58()}`);
  if (!ctx.args.dryRun) {
    console.log("지갑별 잔액 (토큰 / SOL)");
    for (const n of WALLETS) {
      const w = keys[n].publicKey;
      const tok = await tokenBalance(connection, paymentAta(w, mint));
      const lam = await connection.getBalance(w, "confirmed");
      console.log(`  ${n.padEnd(11)} ${w.toBase58()}  토큰 ${String(tok).padStart(8)}  SOL ${sol(lam)}`);
    }
  }
}

run(main);
