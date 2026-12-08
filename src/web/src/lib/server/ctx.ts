// 서버 공용 상태: 환경변수·배치 파일·RPC 연결·Anchor 클라이언트·플랫폼 키·SQLite.
// 서버 전용이다 (클라이언트 컴포넌트에서 가져오지 않는다). RPC 주소(키 포함)는 로그·응답에 넣지 않는다.
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import {
  explorerAddressUrl,
  explorerTxUrl,
  loadEnv,
  loadKeypairFile,
  readDeployment,
  type Deployment,
  type EnvConfig,
} from "@shared/env";
import { PROGRAM_ID } from "@shared/constants";
import {
  configPda,
  creatorPda,
  creatorTokenPda,
  paymentAta,
  pointReservePda,
  vaultPda,
  vaultTokenPda,
} from "@shared/pda";
import { makeProgram, type AdVaultProgram, type ConfigAccounts } from "@shared/tx";
import type { Bps } from "@shared/settlement";
import { openDb, type DB } from "./db";

export interface OnchainConfig extends ConfigAccounts {
  bps: Bps;
}

export interface Ctx {
  env: EnvConfig;
  dep: Deployment;
  connection: Connection;
  program: AdVaultProgram;
  platform: Keypair;
  db: DB;
  mint: PublicKey;
  explorerTx: (sig: string) => string;
  explorerAddress: (addr: string) => string;
}

interface Cache {
  ctx?: Ctx;
  config?: { value: OnchainConfig; at: number };
  rent?: { value: Map<number, number>; at: number };
}

// dev 서버의 HMR에서도 한 벌만 유지한다.
const g = globalThis as unknown as { __adVaultWeb?: Cache };
const cache: Cache = (g.__adVaultWeb ??= {});

/** 배치 파일 값이 pda.ts 계산과 다르면 서버를 시작하지 않는다 (onchain_program §10.3). */
function validateDeployment(dep: Deployment): void {
  const errs: string[] = [];
  const eq = (label: string, got: string | undefined, want: PublicKey) => {
    if (got !== want.toBase58()) errs.push(`${label}: 배치 파일 ${got ?? "(없음)"} ≠ 계산 ${want.toBase58()}`);
  };
  if (!dep.payment_mint) throw new Error("배치 파일에 payment_mint가 없다 — seed:token을 먼저 돌린다");
  const mint = new PublicKey(dep.payment_mint);
  if (dep.program_id && dep.program_id !== PROGRAM_ID.toBase58()) {
    errs.push(`program_id: 배치 파일 ${dep.program_id} ≠ IDL ${PROGRAM_ID.toBase58()}`);
  }
  eq("config", dep.config, configPda()[0]);
  eq("point_reserve_token", dep.point_reserve_token, pointReservePda()[0]);
  if (dep.platform) eq("platform.token_account", dep.platform.token_account, paymentAta(new PublicKey(dep.platform.wallet), mint));
  for (const c of dep.creators) {
    const w = new PublicKey(c.wallet);
    eq(`creators[${c.id}].escrow`, c.escrow, creatorPda(w)[0]);
    eq(`creators[${c.id}].escrow_token`, c.escrow_token, creatorTokenPda(w)[0]);
  }
  for (const m of dep.merchants) {
    const w = new PublicKey(m.wallet);
    eq(`merchants[${m.id}].receive_token_account`, m.receive_token_account, paymentAta(w, mint));
    eq(`merchants[${m.id}].vault`, m.vault, vaultPda(w)[0]);
    eq(`merchants[${m.id}].vault_token`, m.vault_token, vaultTokenPda(w)[0]);
  }
  if (errs.length) throw new Error(`배치 파일과 pda.ts 계산이 다르다:\n${errs.join("\n")}`);
}

export function getCtx(): Ctx {
  if (cache.ctx) return cache.ctx;
  const env = loadEnv();
  const dep = readDeployment(env);
  if (!dep) throw new Error(`배치 파일이 없다: ${env.deploymentFile} (seed:token·seed:onchain을 먼저 돌린다)`);
  if (dep.cluster !== env.cluster) throw new Error(`배치 파일 cluster(${dep.cluster}) ≠ SOLANA_CLUSTER(${env.cluster})`);
  validateDeployment(dep);
  const platform = loadKeypairFile(env.platformKeypairPath);
  if (dep.platform && platform.publicKey.toBase58() !== dep.platform.wallet) {
    throw new Error("PLATFORM_KEYPAIR_PATH의 공개키가 배치 파일 platform.wallet과 다르다");
  }
  const connection = new Connection(env.rpcUrl, { commitment: "confirmed", disableRetryOnRateLimit: false });
  const program = makeProgram(connection);
  const db = openDb(env.sqlitePath, dep, {
    creators: dep.creators.map((c) => ({
      id: c.id,
      wallet: c.wallet,
      escrow: c.escrow ?? creatorPda(new PublicKey(c.wallet))[0].toBase58(),
      escrowToken: c.escrow_token ?? creatorTokenPda(new PublicKey(c.wallet))[0].toBase58(),
    })),
    merchants: dep.merchants.map((m) => ({
      id: m.id,
      wallet: m.wallet,
      receiveToken: m.receive_token_account,
      vault: m.vault ?? vaultPda(new PublicKey(m.wallet))[0].toBase58(),
      vaultToken: m.vault_token ?? vaultTokenPda(new PublicKey(m.wallet))[0].toBase58(),
    })),
  });
  const ctx: Ctx = {
    env,
    dep,
    connection,
    program,
    platform,
    db,
    mint: new PublicKey(dep.payment_mint!),
    explorerTx: (sig) => explorerTxUrl(sig, env),
    explorerAddress: (addr) => explorerAddressUrl(addr, env),
  };
  cache.ctx = ctx;
  return ctx;
}

/** 온체인 Config (변하지 않는 값이라 10분 캐시). 공동 서명 키가 Config.authority와 다르면 예외. */
export async function getOnchainConfig(ctx: Ctx): Promise<OnchainConfig> {
  if (cache.config && Date.now() - cache.config.at < 600_000) return cache.config.value;
  const c = await ctx.program.account.config.fetch(configPda()[0]);
  if (!c.authority.equals(ctx.platform.publicKey)) {
    throw new Error("온체인 Config.authority가 PLATFORM_KEYPAIR_PATH의 키와 다르다 — 공동 서명이 6005로 거절된다");
  }
  const value: OnchainConfig = {
    authority: c.authority,
    paymentMint: c.paymentMint,
    platformToken: c.platformToken,
    pointReserveToken: c.pointReserveToken,
    bps: { adFeeBps: c.adFeeBps, creatorBps: c.creatorBps, pointBps: c.pointBps },
  };
  cache.config = { value, at: Date.now() };
  return value;
}

/** 계정 크기별 Rent (클러스터에서 읽어 10분 캐시 — 금액을 상수로 두지 않는다). */
export async function rentFor(ctx: Ctx, size: number): Promise<number> {
  if (!cache.rent || Date.now() - cache.rent.at > 600_000) cache.rent = { value: new Map(), at: Date.now() };
  const hit = cache.rent.value.get(size);
  if (hit !== undefined) return hit;
  const v = await ctx.connection.getMinimumBalanceForRentExemption(size, "confirmed");
  cache.rent.value.set(size, v);
  return v;
}

/** 계정 크기 (8 + INIT_SPACE, onchain_program §2 실측). */
export const ACCOUNT_SIZE = { orderRecord: 175, visitRecord: 101, touristPoints: 53 } as const;
