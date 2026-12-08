// 브라우저의 체인 접근 — 서버의 RPC 중계(/api/rpc)만 쓴다 (devnet RPC 키는 서버에만 있다).
import { Connection, SendTransactionError, Transaction, VersionedTransaction, type TransactionSignature } from "@solana/web3.js";
import { b64ToBytes, UNREACHABLE_MESSAGE } from "./util";

/**
 * RPC 중계(/api/rpc)에 닿지 못한 오류인지. web3.js는 HTTP 오류를 "502 Bad Gateway: <본문>"으로, 네트워크 끊김을
 * "Failed to fetch"(브라우저마다 다름)로 던진다. 이때 본문(Cloudflare 오류 HTML, 중계 오류 JSON)을 화면에 보이지 않는다.
 * 중계는 upstream 실패를 502로, 요청 과다를 429로 돌려준다 (app/api/rpc). 둘 다 체인의 거절이 아니다.
 */
export function isUnreachableMessage(message: string): boolean {
  return (
    /^\s*(429|5\d\d)\b/.test(message) ||
    /<!doctype html|<html[\s>]/i.test(message) ||
    /Failed to fetch|NetworkError when attempting|fetch failed|Load failed|Network request failed/i.test(message)
  );
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** base58 (솔라나 서명·주소 표기). */
export function base58(bytes: Uint8Array): string {
  const digits: number[] = [];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const byte of bytes) {
    if (byte !== 0) break;
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}

/** 서명된 거래의 서명(거래 ID). 보내기 전에 알 수 있어서, 전송 응답이 끊겨도 나중에 영수증과 대조할 수 있다. */
export function txSignature(tx: Transaction): string | null {
  const s = tx.signature;
  return s && s.some((b) => b !== 0) ? base58(s) : null;
}

let conn: Connection | null = null;

export function browserConnection(): Connection {
  if (!conn) {
    conn = new Connection(`${window.location.origin}/api/rpc`, { commitment: "confirmed", disableRetryOnRateLimit: true });
  }
  return conn;
}

export interface TxFailure {
  kind:
    | "budget" // 6002
    | "expired" // 6001
    | "already_paid" // already in use (order_record)
    | "blockhash" // 승인이 약 30초를 넘김
    | "self" // 2040 / 6004
    | "tampered" // 서명 검증 실패
    | "no_sol"
    | "no_token"
    | "unauthorized" // 6006
    | "wallet_changed"
    | "user_rejected"
    | "unreachable" // 서버·RPC 중계에 닿지 못함 (체인의 거절이 아니다)
    | "other";
  text: string;
  code: number | null;
  logLine: string | null;
}

/** 프로그램·런타임 오류를 화면 문구로 바꾼다 (solana_pay §6 4번 표). Custom(0)·Custom(1)만 보고 판단하지 않는다. */
export function describeFailure(logs: string[], message: string, orderRecord?: string): TxFailure {
  const all = [message, ...logs].join("\n");
  let code: number | null = null;
  for (const l of logs) {
    const m = /Error Number: (\d+)/.exec(l);
    if (m) code = Number(m[1]);
  }
  if (code === null) {
    const hex = /custom program error: 0x([0-9a-fA-F]+)/.exec(all);
    if (hex) code = parseInt(hex[1], 16);
  }
  if (code === null) {
    const c = /"Custom":\s*(\d+)/.exec(all);
    if (c) code = Number(c[1]);
  }
  const logLine = logs.find((l) => /Error|failed|already in use|insufficient/i.test(l)) ?? (message.split("\n")[0] || null);
  const f = (kind: TxFailure["kind"], text: string): TxFailure => ({ kind, text, code, logLine });
  // 프로그램 오류 번호도 로그도 없이 연결 오류 모양이면 체인 거절이 아니라 연결 실패다. 원문(HTML·중계 본문)은 버린다.
  if (code === null && logs.length === 0 && isUnreachableMessage(message)) return { kind: "unreachable", text: UNREACHABLE_MESSAGE, code: null, logLine: null };
  if (/User rejected|rejected the request|declined/i.test(all)) return f("user_rejected", "지갑에서 승인을 취소했습니다");
  if (code === 6002) return f("budget", "광고 예산 부족 — 보상 없음");
  if (code === 6001) return f("expired", "주문이 만료되었습니다");
  if (/already in use/i.test(all) && (!orderRecord || all.includes(orderRecord))) return f("already_paid", "이미 결제된 주문입니다");
  if (/Blockhash not found|block height exceeded|BlockhashNotFound/i.test(all)) return f("blockhash", "승인 시간이 지났습니다. 새 거래로 다시 시도합니다");
  if (code === 2040 || code === 6004) return f("self", "가게 본인 지갑으로는 결제할 수 없습니다");
  if (/SignatureFailure|signature verification/i.test(all)) return f("tampered", "주문 내용이 바뀐 거래입니다 (거절됨)");
  if (code === 6006) return f("unauthorized", "권한이 없습니다 (금고 주인만 인출할 수 있습니다)");
  if (code === 1 && /insufficient lamports/i.test(all)) return f("no_sol", "수수료용 devnet SOL이 부족합니다");
  if (code === 1 && /insufficient funds/i.test(all)) return f("no_token", "결제 토큰이 부족합니다");
  if (code === 6000) return f("other", "금액이 0입니다");
  if (code === 6007) return f("other", "금고 잔액보다 큰 인출입니다");
  return f("other", logLine ? `거래 실패: ${logLine}` : `거래 실패: ${message.slice(0, 160)}`);
}

export function failureFromError(e: unknown, orderRecord?: string): TxFailure {
  const logs = (e instanceof SendTransactionError ? e.logs : (e as { logs?: string[] })?.logs) ?? [];
  const message = e instanceof Error ? e.message : String(e);
  return describeFailure(logs ?? [], message, orderRecord);
}

/**
 * 서명하지 않은 거래를 시뮬레이션만 한다 (서명 검증 끔, blockhash 그대로). 체인 상태는 바뀌지 않는다.
 * 프로그램이 거절하면 그 사유(TxFailure), 받아들이면 "ok". 서명·전송 없이 프로그램 거절을 보이는 데 쓴다 (solana_pay §6).
 */
export async function simulateUnsigned(base64Tx: string, orderRecord?: string): Promise<"ok" | TxFailure> {
  const vtx = VersionedTransaction.deserialize(b64ToBytes(base64Tx));
  let res: Awaited<ReturnType<Connection["simulateTransaction"]>>;
  try {
    res = await browserConnection().simulateTransaction(vtx, {
      sigVerify: false,
      replaceRecentBlockhash: false,
      commitment: "confirmed",
    });
  } catch (e) {
    // 중계 502·끊김은 sendSigned와 같은 규칙으로 바꾼다 (kind "unreachable"). 원문을 그대로 던지지 않는다.
    throw failureFromError(e, orderRecord);
  }
  if (res.value.err) return describeFailure(res.value.logs ?? [], JSON.stringify(res.value.err), orderRecord);
  return "ok";
}

/** 서명된 거래를 preflight를 켜고 보낸다. 실패하면 TxFailure를 던진다. */
export async function sendSigned(tx: Transaction, orderRecord?: string): Promise<TransactionSignature> {
  try {
    return await browserConnection().sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
  } catch (e) {
    throw failureFromError(e, orderRecord);
  }
}

/** 서명 상태 한 번 보기: 확정이면 "ok", 실패면 TxFailure, 아직이면 null. */
export async function checkSignature(sig: string, orderRecord?: string): Promise<"ok" | TxFailure | null> {
  const c = browserConnection();
  const st = (await c.getSignatureStatuses([sig])).value[0];
  if (!st) return null;
  if (st.err) {
    const t = await c.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null);
    return describeFailure(t?.meta?.logMessages ?? [], JSON.stringify(st.err), orderRecord);
  }
  return st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized" ? "ok" : null;
}

/** 확정까지 1.5초 간격으로 기다린다 (최대 timeoutMs). */
export async function waitConfirmed(sig: string, timeoutMs = 60_000): Promise<"ok" | TxFailure | "timeout"> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const r = await checkSignature(sig).catch(() => null);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 1500));
  }
  return "timeout";
}

export function isTxFailure(e: unknown): e is TxFailure {
  return typeof e === "object" && e !== null && "kind" in e && "text" in e;
}
