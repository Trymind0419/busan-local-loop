// API 응답·오류 형식 (api/README §2). Solana Pay 엔드포인트만 {message, code, details} 형식.
import { NextResponse } from "next/server";

export type ErrorCode =
  | "INVALID_REQUEST"
  | "MERCHANT_NOT_FOUND"
  | "ORDER_NOT_FOUND"
  | "ORDER_ALREADY_PAID"
  | "ORDER_EXPIRED"
  | "VAULT_NOT_FOUND"
  | "REWARD_UNAVAILABLE"
  | "SELF_PAYMENT"
  | "NO_TOKEN_ACCOUNT"
  | "INSUFFICIENT_TOKEN"
  | "INSUFFICIENT_SOL"
  | "COURSE_NOT_FOUND"
  | "CREATOR_NOT_FOUND"
  | "WALLET_MISMATCH"
  | "DEMO_DISABLED"
  | "RPC_ERROR"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  INVALID_REQUEST: 400,
  MERCHANT_NOT_FOUND: 404,
  ORDER_NOT_FOUND: 404,
  ORDER_ALREADY_PAID: 409,
  ORDER_EXPIRED: 410,
  VAULT_NOT_FOUND: 409,
  REWARD_UNAVAILABLE: 409,
  SELF_PAYMENT: 409,
  NO_TOKEN_ACCOUNT: 409,
  INSUFFICIENT_TOKEN: 409,
  INSUFFICIENT_SOL: 409,
  COURSE_NOT_FOUND: 404,
  CREATOR_NOT_FOUND: 404,
  WALLET_MISMATCH: 409,
  DEMO_DISABLED: 404,
  RPC_ERROR: 502,
  INTERNAL: 500,
};

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const NO_STORE = { "Cache-Control": "no-store" };

export function ok(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

/** RPC 오류 메시지에서 RPC 주소(키 포함)를 지운다. */
export function scrub(msg: string): string {
  return msg.replace(/https?:\/\/[^\s"')]+/g, "<rpc>");
}

function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  const looksRpc = /fetch failed|ECONN|ETIMEDOUT|429|502|503|504|Too Many Requests|failed to get|network/i.test(msg);
  console.error("[api]", scrub(msg));
  return looksRpc
    ? new ApiError("RPC_ERROR", "네트워크 오류입니다. 잠시 후 다시 시도해 주세요", { cause: scrub(msg).slice(0, 300) })
    : new ApiError("INTERNAL", scrub(msg).slice(0, 300));
}

/** 일반 API 오류: {"error": {code, message, details}} */
export function fail(e: unknown) {
  const err = toApiError(e);
  return NextResponse.json(
    { error: { code: err.code, message: err.message, details: err.details ?? {} } },
    { status: err.status, headers: NO_STORE },
  );
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

/** Solana Pay 오류: {message, code, details} (solana_pay §7). message는 80자 이내. */
export function failPay(e: unknown) {
  const err = toApiError(e);
  return NextResponse.json(
    { message: err.message.slice(0, 80), code: err.code, details: err.details ?? {} },
    { status: err.status, headers: { ...NO_STORE, ...CORS } },
  );
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError("INVALID_REQUEST", "본문이 JSON이 아닙니다", { field: "body" });
  }
}

/** QR·아이콘에 쓸 공개 주소. PUBLIC_BASE_URL이 없으면 요청이 들어온 주소(터널 포함)를 쓴다. */
export function baseUrl(req: Request, configured: string | undefined): string {
  if (configured && process.env.PUBLIC_BASE_URL) return configured.replace(/\/+$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  if (host) return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
  return (configured ?? "http://localhost:9100").replace(/\/+$/, "");
}

export const fmtWon = (n: number | bigint) => `${Number(n).toLocaleString("ko-KR")}원`;
