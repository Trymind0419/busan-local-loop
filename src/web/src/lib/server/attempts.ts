// 주문별 마지막 결제 시도 (orders §3.3, sqlite_schema §2.10, ADR-016).
// POST /api/pay/{id}의 결과(발급·거절)를 주문당 1줄로 덮어쓰고, GET /api/orders/{id}가 last_attempt로 내보낸다.
// Phantom은 서버 거절 이유를 보여 주지 않으므로 QR을 띄운 가게 화면이 이것으로 이유를 알린다.
// 결제 거래·서명 흐름은 건드리지 않는다 (기록과 표시만).
import { PublicKey } from "@solana/web3.js";
import type { LastAttempt } from "@/lib/types";
import { nowSec, type DB } from "./db";
import { ApiError, isU64String, scrub } from "./http";

/** 지갑 주소를 앞 4자…뒤 4자로 줄인다. 공개키 형식이 아니면 null. */
export function shortAccount(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const k = new PublicKey(v).toBase58();
    return `${k.slice(0, 4)}…${k.slice(-4)}`;
  } catch {
    return null;
  }
}

const BASE58_KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** details.field로 남길 수 있는 값: 결제 경로(buildPay·getOrderRow)가 실제로 넘기는 상수만 (Codex 4f 🟡). 나머지는 버린다. */
const FIELD_ALLOW = new Set(["account", "order_id"]);

/**
 * 기록·응답에 넣을 details만 남긴다 (ADR-016 #3): 숫자·참거짓과 허용 목록의 `field`는 그대로, 공개키 모양 문자열은 줄이고,
 * 나머지 문자열(RPC 오류 원문 `cause`, URL 등)과 객체는 버린다.
 */
export function safeDetails(d: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d ?? {})) {
    // field는 자료형보다 먼저 허용 목록으로 본다 ({field: 42}·{field: false}도 버린다, Codex 4f 재검수 🟡).
    if (k === "field") {
      if (typeof v === "string" && FIELD_ALLOW.has(v)) out[k] = v;
    } else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string" && BASE58_KEY.test(v)) {
      const s = shortAccount(v);
      if (s) out[k] = s;
    }
  }
  return out;
}

export type AttemptInput =
  | { kind: "issued"; message: string; details?: Record<string, unknown> }
  | { kind: "rejected"; error: ApiError };

/**
 * 주문의 마지막 시도를 덮어쓴다. 주문이 없거나 주문 번호 형식이 틀리면 아무것도 하지 않는다 (false).
 * 기록 실패가 결제 응답을 바꾸지 않도록 부르는 쪽은 예외를 삼킨다 (recordAttemptSafe).
 */
export function recordAttempt(db: DB, orderId: string, account: unknown, input: AttemptInput, at = nowSec()): boolean {
  if (!isU64String(orderId)) return false;
  const exists = db.prepare("SELECT 1 FROM orders WHERE order_id = ?").get(orderId);
  if (!exists) return false;
  const kind = input.kind;
  const code = input.kind === "rejected" ? input.error.code : null;
  const message = scrub(input.kind === "rejected" ? input.error.message : input.message).slice(0, 200);
  const details = JSON.stringify(safeDetails(input.kind === "rejected" ? input.error.details : input.details));
  db.prepare(
    `INSERT INTO order_pay_attempts (order_id, seq, kind, code, message, details, account, at)
     VALUES (?, 1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(order_id) DO UPDATE SET
       seq = order_pay_attempts.seq + 1, kind = excluded.kind, code = excluded.code, message = excluded.message,
       details = excluded.details, account = excluded.account, at = excluded.at`,
  ).run(orderId, kind, code, message, details, shortAccount(account), at);
  return true;
}

/** recordAttempt + 예외를 로그로만 남긴다 (결제 응답에 영향 없음, ADR-016 #1). */
export function recordAttemptSafe(db: DB, orderId: string, account: unknown, input: AttemptInput): void {
  try {
    recordAttempt(db, orderId, account, input);
  } catch (e) {
    console.error("[attempts] 결제 시도 기록 실패", orderId, scrub(e instanceof Error ? e.message : String(e)));
  }
}

interface AttemptRow {
  seq: number;
  kind: "rejected" | "issued";
  code: string | null;
  message: string;
  details: string;
  account: string | null;
  at: number;
}

export function getLastAttempt(db: DB, orderId: string): LastAttempt | null {
  const r = db.prepare("SELECT seq, kind, code, message, details, account, at FROM order_pay_attempts WHERE order_id = ?").get(orderId) as
    | AttemptRow
    | undefined;
  if (!r) return null;
  let details: Record<string, unknown> = {};
  try {
    const p = JSON.parse(r.details) as unknown;
    if (p && typeof p === "object" && !Array.isArray(p)) details = p as Record<string, unknown>;
  } catch {
    /* 깨진 값은 빈 객체 */
  }
  return { seq: r.seq, kind: r.kind, code: r.code, message: r.message, details, at: r.at, account: r.account };
}
