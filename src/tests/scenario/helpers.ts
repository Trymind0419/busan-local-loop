// 시나리오 테스트 도우미 — Surfpool(또는 devnet)에 거래를 보내고 잔액·기록을 읽는다.
// 거래는 shared/tx.ts로 만들고 platform 키로 부분 서명한 뒤 관광객 키로 서명한다 (웹 서버와 같은 순서).
import { Connection, Keypair, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { ERROR_NAME_TO_CODE } from "../../shared/constants";
import { type Deployment, type EnvConfig, loadEnv, loadKey, readDeployment } from "../../shared/env";
import { paymentAta, vaultPda, vaultTokenPda, visitPda, pointsPda, creatorPda, creatorTokenPda, orderPda } from "../../shared/pda";
import { tokenBalance } from "../../shared/token2022";
import { buildPayTransaction, makeProgram, type ConfigAccounts, type PayParams } from "../../shared/tx";

export const n = (x: { toString(): string }) => BigInt(x.toString());

export interface World {
  env: EnvConfig;
  connection: Connection;
  program: ReturnType<typeof makeProgram>;
  deployment: Deployment;
  mint: PublicKey;
  config: ConfigAccounts;
  keys: Record<"platform" | "merchant_a" | "merchant_b" | "tourist_1" | "tourist_2" | "creator", Keypair>;
}

export async function loadWorld(): Promise<World> {
  const env = loadEnv();
  const connection = new Connection(env.rpcUrl, { commitment: "confirmed" });
  const deployment = readDeployment(env);
  if (!deployment?.payment_mint || !deployment.config) {
    throw new Error("배치 파일에 시드 결과가 없다 — seed:token, seed:onchain을 먼저 돌린다");
  }
  const program = makeProgram(connection);
  const cfg = await program.account.config.fetch(deployment.config);
  const keys = Object.fromEntries(
    ["platform", "merchant_a", "merchant_b", "tourist_1", "tourist_2", "creator"].map((k) => [k, loadKey(env, k)]),
  ) as World["keys"];
  return {
    env,
    connection,
    program,
    deployment,
    mint: new PublicKey(deployment.payment_mint),
    config: {
      authority: cfg.authority,
      paymentMint: cfg.paymentMint,
      platformToken: cfg.platformToken,
      pointReserveToken: cfg.pointReserveToken,
    },
    keys,
  };
}

/** 체인 시각 (초). 서버 시계가 아니라 Clock과 같은 시계를 본다. */
export async function chainTime(connection: Connection): Promise<number> {
  for (let i = 0; i < 10; i++) {
    const slot = await connection.getSlot("confirmed");
    const t = await connection.getBlockTime(slot);
    if (t) return t;
    await new Promise((r) => setTimeout(r, 300));
  }
  return Math.floor(Date.now() / 1000);
}

let orderSeq = 0n;
/** 서버의 채번 규칙(max(직전+1, 밀리초×1000))과 같은 모양의 고유 주문 ID. */
export function nextOrderId(): bigint {
  const base = BigInt(Date.now()) * 1000n;
  orderSeq = base > orderSeq ? base : orderSeq + 1n;
  return orderSeq;
}

export interface PayOpts {
  tourist: Keypair;
  orderId?: bigint;
  amount: bigint;
  onCourse: boolean;
  expectReward: boolean;
  expiresAt?: number;
  /** 공동 서명 키 (기본 platform). 6005 시험에서 다른 키를 준다. */
  cosigner?: Keypair;
  /** 계정 목록에 넣을 config.authority (기본 온체인 값). */
  authorityOverride?: PublicKey;
  merchant?: PublicKey;
  merchantReceiveToken?: PublicKey;
  /** 제작자 지갑 (기본 시드의 creator). 3012 시험에서 등록 안 된 지갑을 준다. */
  creator?: PublicKey;
  /** 서명 전에 명령을 고친다 (계정 바꿔치기·서명자 표시 빼기 시험). */
  mutate?: (ix: TransactionInstruction) => void;
  /** 공동 서명을 하지 않는다 (mutate로 platform_signer의 서명자 표시를 뺀 경우). */
  noCosign?: boolean;
}

/** 서명 끝난 pay 거래를 만든다 (platform 부분 서명 → 관광객 서명). */
export async function buildSignedPay(w: World, o: PayOpts): Promise<{ tx: Transaction; orderId: bigint; expiresAt: number }> {
  const merchant = o.merchant ?? w.keys.merchant_a.publicKey;
  const orderId = o.orderId ?? nextOrderId();
  const expiresAt = o.expiresAt ?? (await chainTime(w.connection)) + 300;
  const params: PayParams = {
    program: w.program,
    orderId,
    amount: o.amount,
    expiresAt,
    onCourse: o.onCourse,
    expectReward: o.expectReward,
    tourist: o.tourist.publicKey,
    merchant,
    merchantReceiveToken: o.merchantReceiveToken ?? paymentAta(merchant, w.mint),
    creator: o.creator ?? w.keys.creator.publicKey,
    config: { ...w.config, authority: o.authorityOverride ?? w.config.authority },
  };
  const { blockhash } = await w.connection.getLatestBlockhash("confirmed");
  const tx = await buildPayTransaction(params, blockhash);
  o.mutate?.(tx.instructions[0]);
  if (!o.noCosign) tx.partialSign(o.cosigner ?? w.keys.platform);
  tx.partialSign(o.tourist);
  return { tx, orderId, expiresAt };
}

export async function buildSigned(w: World, ixs: TransactionInstruction[], feePayer: Keypair, extra: Keypair[] = []): Promise<Transaction> {
  const { blockhash } = await w.connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: feePayer.publicKey, recentBlockhash: blockhash }).add(...ixs);
  tx.sign(feePayer, ...extra);
  return tx;
}

/** 전송 + 확정 대기. 성공하면 서명을 돌려준다. 실패하면 예외(로그 포함). */
export async function sendOk(w: World, tx: Transaction): Promise<string> {
  const sig = await w.connection.sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
  const res = await w.connection.confirmTransaction(sig, "confirmed");
  if (res.value.err) throw new Error(`거래 실패 ${sig}: ${JSON.stringify(res.value.err)}`);
  return sig;
}

/** 전송이 거절되면 거절 문구(메시지 + 로그)를 돌려준다. 성공하면 테스트를 실패시킨다. */
export async function sendRejected(w: World, tx: Transaction): Promise<string> {
  try {
    const sig = await w.connection.sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
    await w.connection.confirmTransaction(sig, "confirmed");
  } catch (e) {
    const err = e as { message?: string; logs?: string[]; getLogs?: (c: Connection) => Promise<string[]> };
    let logs = err.logs;
    if (!logs && typeof err.getLogs === "function") {
      try {
        logs = await err.getLogs(w.connection);
      } catch {
        /* 로그를 못 받아도 메시지로 판정한다 */
      }
    }
    return `${err.message ?? String(e)}\n${(logs ?? []).join("\n")}`;
  }
  throw new Error("거절되어야 할 거래가 성공했다");
}

/** 거절 문구에 프로그램 오류 코드(이름·번호·16진)가 있는가. */
export function hasProgramError(text: string, name: keyof typeof ERROR_NAME_TO_CODE | string): boolean {
  const code = ERROR_NAME_TO_CODE[name];
  return (
    text.includes(`Error Code: ${name}`) ||
    text.includes(`Error Number: ${code}`) ||
    text.toLowerCase().includes(`0x${code.toString(16)}`) ||
    text.includes(`"Custom":${code}`)
  );
}

/**
 * Anchor 공통 오류(2xxx·3xxx·4xxx)가 거절 문구에 있는가.
 * account를 주면 로그의 `caused by account: <이름>`까지 맞아야 한다 (어느 계정에서 막혔는지).
 */
export function hasAnchorError(text: string, name: string, code: number, account?: string): boolean {
  const hit =
    text.includes(`Error Code: ${name}`) ||
    text.includes(`Error Number: ${code}`) ||
    text.includes(`"Custom":${code}`) ||
    text.toLowerCase().includes(`custom program error: 0x${code.toString(16)}`);
  // 로그 형식: "AnchorError caused by account: merchant. Error Code: …" — 마침표까지 맞춰 merchant_vault 같은 앞부분 겹침을 막는다
  return hit && (account === undefined || text.includes(`caused by account: ${account}.`));
}

/** 거절 문구에서 오류를 설명하는 첫 줄 (테스트 출력에 증거로 남긴다). */
export function errorLine(text: string): string {
  return (
    text.split("\n").find((l) => /AnchorError|insufficient (funds|lamports)/i.test(l))?.trim() ??
    text.split("\n")[0].slice(0, 200)
  );
}

/** 로그에서 처음 실패한 프로그램 주소 (§5.1: Custom(n)은 숫자만 보고 판단하지 않는다). */
export function firstFailedProgram(text: string): string | null {
  return text.match(/Program (\w+) failed: /)?.[1] ?? null;
}

/** 명령의 계정 자리 하나를 다른 주소로 바꾼다 (서명자·쓰기 표시는 그대로). */
export function swapAccount(ix: TransactionInstruction, from: PublicKey, to: PublicKey): void {
  const meta = ix.keys.find((k) => k.pubkey.equals(from));
  if (!meta) throw new Error(`명령에 ${from.toBase58()} 계정이 없다`);
  meta.pubkey = to;
}

/** 명령에서 그 계정의 서명자 표시를 뺀다 (서명 없이 보내는 거래). */
export function dropSigner(ix: TransactionInstruction, key: PublicKey): void {
  const meta = ix.keys.find((k) => k.pubkey.equals(key));
  if (!meta) throw new Error(`명령에 ${key.toBase58()} 계정이 없다`);
  meta.isSigner = false;
}

/** Surfpool 치트코드 (localnet 전용 — 계정 쓰기·프로그램 복제). */
export async function surfnet<T = unknown>(w: World, method: string, params: unknown[]): Promise<T> {
  if (w.env.cluster !== "localnet") throw new Error("Surfpool 치트코드는 localnet에서만 쓴다");
  const res = await fetch(w.env.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result as T;
}

export async function computeUnits(w: World, sig: string): Promise<number | null> {
  for (let i = 0; i < 10; i++) {
    const t = await w.connection.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (t?.meta) return t.meta.computeUnitsConsumed ?? null;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

// ───────────── 상태 읽기 ─────────────

export interface Snapshot {
  vaultTokenA: bigint;
  receiveA: bigint;
  vaultTokenB: bigint;
  tourist1: bigint;
  tourist2: bigint;
  creatorToken: bigint;
  pointReserve: bigint;
  platformToken: bigint;
  merchantAToken: bigint;
}

export async function snapshot(w: World): Promise<Snapshot> {
  const c = w.connection;
  const a = w.keys.merchant_a.publicKey;
  return {
    vaultTokenA: await tokenBalance(c, vaultTokenPda(a)[0]),
    receiveA: await tokenBalance(c, paymentAta(a, w.mint)),
    vaultTokenB: await tokenBalance(c, vaultTokenPda(w.keys.merchant_b.publicKey)[0]),
    tourist1: await tokenBalance(c, paymentAta(w.keys.tourist_1.publicKey, w.mint)),
    tourist2: await tokenBalance(c, paymentAta(w.keys.tourist_2.publicKey, w.mint)),
    creatorToken: await tokenBalance(c, creatorTokenPda(w.keys.creator.publicKey)[0]),
    pointReserve: await tokenBalance(c, w.config.pointReserveToken),
    platformToken: await tokenBalance(c, w.config.platformToken),
    merchantAToken: await tokenBalance(c, paymentAta(a, w.mint)),
  };
}

export async function vaultA(w: World) {
  return w.program.account.merchantVault.fetchNullable(vaultPda(w.keys.merchant_a.publicKey)[0]);
}
export async function visit(w: World, tourist: PublicKey) {
  return w.program.account.visitRecord.fetchNullable(visitPda(w.keys.merchant_a.publicKey, tourist)[0]);
}
export async function points(w: World, tourist: PublicKey) {
  return w.program.account.touristPoints.fetchNullable(pointsPda(tourist)[0]);
}
export async function escrow(w: World) {
  return w.program.account.creatorEscrow.fetch(creatorPda(w.keys.creator.publicKey)[0]);
}
export async function orderRecord(w: World, orderId: bigint) {
  return w.program.account.orderRecord.fetchNullable(orderPda(w.keys.merchant_a.publicKey, orderId)[0]);
}
