// 시드·리셋 스크립트 공통 (onchain_program §8.0). 프로그램 로직을 다시 구현하지 않는다 — IDL 클라이언트와 shared/ 함수만 쓴다.
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  assertCluster,
  type Cluster,
  type Deployment,
  type EnvConfig,
  loadEnv,
  parseCluster,
  readDeployment,
  WrongClusterError,
  explorerTxUrl,
} from "../shared/env";
import { makeProgram, type AdVaultProgram } from "../shared/tx";

// ───────────── 종료 코드 (§8.0) ─────────────
export const EXIT = { OK: 0, UNEXPECTED: 1, FUNDS: 2, STATE: 3, CLUSTER: 4 } as const;

/** SOL·토큰 부족 → 종료 코드 2 */
export class InsufficientFundsError extends Error {}
/** 온체인 상태가 기대와 다름 → 종료 코드 3 */
export class StateMismatchError extends Error {}
/** 사용법 오류 → 종료 코드 1 */
export class UsageError extends Error {}

export interface Args {
  cluster?: Cluster;
  dryRun: boolean;
  dbOnly: boolean;
  newCast: boolean;
  printImport?: string;
}

export function parseArgs(argv = process.argv.slice(2)): Args {
  const a: Args = { dryRun: false, dbOnly: false, newCast: false };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === "--") continue;
    else if (t === "--cluster") a.cluster = parseCluster(argv[++i]);
    else if (t === "--dry-run") a.dryRun = true;
    else if (t === "--db-only") a.dbOnly = true;
    else if (t === "--new-cast") a.newCast = true;
    else if (t === "--print-import") a.printImport = argv[++i];
    else throw new UsageError(`알 수 없는 인자: ${t}`);
  }
  return a;
}

export interface Ctx {
  args: Args;
  env: EnvConfig;
  connection: Connection;
  program: AdVaultProgram;
  deployment: Deployment | null;
}

export async function bootstrap(args: Args): Promise<Ctx> {
  const env = loadEnv({ cluster: args.cluster });
  const connection = new Connection(env.rpcUrl, { commitment: "confirmed" });
  await assertCluster(connection, env.cluster);
  return { args, env, connection, program: makeProgram(connection), deployment: readDeployment(env) };
}

export function run(main: () => Promise<void>): void {
  main().then(
    () => process.exit(EXIT.OK),
    (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof WrongClusterError) {
        console.error(`[클러스터 오류] ${msg}`);
        process.exit(EXIT.CLUSTER);
      }
      if (e instanceof InsufficientFundsError) {
        console.error(`[SOL·토큰 부족] ${msg}`);
        process.exit(EXIT.FUNDS);
      }
      if (e instanceof StateMismatchError) {
        console.error(`[온체인 상태가 기대와 다름] ${msg}`);
        process.exit(EXIT.STATE);
      }
      if (e instanceof UsageError) {
        console.error(`[사용법] ${msg}`);
        process.exit(EXIT.UNEXPECTED);
      }
      console.error(e);
      process.exit(EXIT.UNEXPECTED);
    },
  );
}

// ───────────── 출력 ─────────────
export const done = (label: string, detail: string) => console.log(`[done] ${label} ${detail}`);
export const skip = (label: string, detail: string) => console.log(`[skip] ${label} ${detail}`);
export const plan = (label: string, detail: string) => console.log(`[dry-run] ${label} ${detail}`);

/** 거래 서명(첫 서명자가 fee payer)을 보내고 확정을 기다린 뒤 서명 문자열을 돌려준다. */
export async function send(
  ctx: Ctx,
  label: string,
  ixs: TransactionInstruction[],
  signers: Keypair[],
): Promise<string> {
  if (ctx.args.dryRun) {
    plan(label, `거래 ${ixs.length}개 명령, 서명자 ${signers.map((s) => s.publicKey.toBase58().slice(0, 6)).join(",")}`);
    return "";
  }
  const tx = new Transaction().add(...ixs);
  const sig = await sendAndConfirmTransaction(ctx.connection, tx, signers, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  done(label, `${sig}\n       ${explorerTxUrl(sig, ctx.env)}`);
  return sig;
}

export const sol = (lamports: number | bigint) => (Number(lamports) / LAMPORTS_PER_SOL).toFixed(4);

export function transferSol(from: PublicKey, to: PublicKey, lamports: number): TransactionInstruction {
  return SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports });
}

/** 지갑이 target SOL보다 적으면 모자란 만큼의 lamports를 돌려준다 (이미 충분하면 0). */
export async function solShortfall(connection: Connection, wallet: PublicKey, targetSol: number): Promise<number> {
  const have = await connection.getBalance(wallet, "confirmed");
  return Math.max(0, Math.round(targetSol * LAMPORTS_PER_SOL) - have);
}

export function requireDeployment(ctx: Ctx, what: string): Deployment {
  if (!ctx.deployment) throw new StateMismatchError(`${ctx.env.deploymentFile}가 없다 — ${what} 전에 seed:token을 먼저 돌린다`);
  return ctx.deployment;
}

/** base58 인코딩 (Phantom 가져오기용 비밀키 출력 전용. 의존성을 늘리지 않으려고 직접 구현). */
export function base58Encode(bytes: Uint8Array): string {
  const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = "";
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b === 0) out = "1" + out;
    else break;
  }
  return out;
}
