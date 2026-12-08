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
  | "DEMO_LOCAL_ONLY"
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
  DEMO_LOCAL_ONLY: 403,
  RPC_ERROR: 502,
  INTERNAL: 500,
};

/** 모든 오류 코드 (화면 문구 매핑이 빠짐없이 덮는지 테스트가 본다 — payBlock.ts). */
export const ERROR_CODES = Object.keys(STATUS) as ErrorCode[];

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

export function toApiError(e: unknown): ApiError {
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

/** 요청 본문은 JSON 객체여야 한다 (null·배열·숫자는 400). */
export async function readJson<T extends object>(req: Request): Promise<Partial<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError("INVALID_REQUEST", "본문이 JSON이 아닙니다", { field: "body" });
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "본문은 JSON 객체여야 합니다", { field: "body" });
  }
  return body as Partial<T>;
}

/** u64 범위의 10진 정수 문자열인가 (주문 번호 등). */
export function isU64String(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{1,20}$/.test(v)) return false;
  return BigInt(v) <= 18446744073709551615n;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
function hostName(h: string): string {
  const v = h.split(",")[0].trim().toLowerCase();
  if (v.startsWith("[")) return v.slice(0, v.indexOf("]") + 1);
  return v.replace(/:\d+$/, "");
}
function isLoopbackIp(ip: string): boolean {
  const v = ip.trim().toLowerCase().replace(/^::ffff:/, "");
  return v === "::1" || /^127\.\d+\.\d+\.\d+$/.test(v);
}

/**
 * 서버가 루프백 주소에만 바인딩되었는가. run.sh가 `APP_HOST`(기본 127.0.0.1)를 내보내고 그 주소로 `next -H`를 켠다.
 * 0.0.0.0 등으로 켜면 같은 망의 기기가 Host 헤더를 꾸며 들어올 수 있으므로 데모 서명을 아예 끈다.
 * run.sh를 거치지 않고 켠 서버(APP_HOST 없음)도 끈다.
 */
export function boundToLoopback(): boolean {
  return LOOPBACK_HOSTS.has((process.env.APP_HOST ?? "").trim().toLowerCase());
}

/**
 * 같은 PC(loopback)에서 온 요청인가 (ADR-015 #1). 1차 경계는 TCP 리스너다: 서버가 127.0.0.1에만 바인딩되어
 * 같은 PC의 프로세스(브라우저·cloudflared)만 연결할 수 있다. 그중 터널(cloudflared)을 거친 요청은 Cloudflare 헤더가
 * 붙고 Host가 터널 주소라 false다. 데모 키로 서명·전송하는 API는 이 검사를 통과해야 한다.
 */
export function isLoopbackRequest(req: Request): boolean {
  if (!boundToLoopback()) return false;
  const h = req.headers;
  if (h.get("cf-connecting-ip") || h.get("cf-ray") || h.get("cdn-loop")) return false;
  const hosts = [h.get("host"), h.get("x-forwarded-host")].filter((x): x is string => Boolean(x));
  if (!hosts.length || !hosts.every((x) => LOOPBACK_HOSTS.has(hostName(x)))) return false;
  const xff = h.get("x-forwarded-for");
  if (xff && !xff.split(",").every(isLoopbackIp)) return false;
  return true;
}

export function requireLoopback(req: Request): void {
  if (!isLoopbackRequest(req)) {
    throw new ApiError("DEMO_LOCAL_ONLY", "데모 서명·전송은 촬영 PC(localhost) 화면에서만 쓸 수 있습니다");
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
