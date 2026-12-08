// 화면 공용 도구 (브라우저). 화면 용어 규칙: 금액은 원 + 천 단위 쉼표, 주소는 축약 (orders §3.2).
import type { ApiErrorBody } from "@/lib/types";

export const won = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n.toLocaleString("ko-KR")}원`);
export const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("ko-KR"));
export const short = (a: string | null | undefined) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "—");

export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** 서버에 닿지 못했을 때 (게이트웨이·터널 오류, 네트워크 끊김). 화면은 이 문구만 보이고 응답 본문은 보이지 않는다. */
export const SERVER_UNREACHABLE = "SERVER_UNREACHABLE";
export const UNREACHABLE_MESSAGE = "서버에 잠시 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.";

/** 게이트웨이·프록시가 돌려주는 상태 (502·503·504, Cloudflare 520~530). 이때 본문은 서버가 아니라 그 앞단의 HTML이다. */
export const isGatewayStatus = (status: number) => status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 530);

/**
 * 오류 응답 → HttpError. 서버가 보낸 JSON 오류({error:{...}} 또는 Solana Pay의 {message, code})의 메시지만 화면에 쓴다.
 * 본문이 JSON이 아니거나(HTML 오류 쪽 등) 메시지가 없으면 본문을 쓰지 않고 상태에 맞는 문구로 바꾼다:
 * - 게이트웨이 상태, 또는 오류 코드 없는 429·5xx(HTML 500 포함) → 연결 실패 SERVER_UNREACHABLE (ADR-018 #3)
 * - 그 밖(코드 없는 404 같은 4xx 등) → HTTP_<상태> + 상태 문구
 */
export function toHttpError(status: number, text: string): HttpError {
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const b = (body !== null && typeof body === "object" ? body : {}) as ApiErrorBody;
  const details = b.error?.details ?? b.details ?? {};
  const message = b.error?.message ?? b.message;
  const code = b.error?.code ?? b.code;
  if (typeof message === "string" && message.trim()) {
    return new HttpError(status, code ?? `HTTP_${status}`, message, details);
  }
  if (isGatewayStatus(status) || (!code && (status === 429 || status >= 500))) return new HttpError(status, SERVER_UNREACHABLE, UNREACHABLE_MESSAGE);
  return new HttpError(status, code ?? `HTTP_${status}`, `요청을 처리하지 못했어요 (HTTP ${status})`, details);
}

/** 서버 API 호출. 오류는 HttpError로 던진다 (toHttpError). 요청 자체가 실패하면(네트워크 끊김) status 0의 연결 오류. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  let text: string;
  try {
    res = await fetch(path, {
      ...rest,
      cache: "no-store",
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(rest.headers ?? {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
    text = await res.text();
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e; // 호출한 쪽이 취소한 것은 그대로
    throw new HttpError(0, SERVER_UNREACHABLE, UNREACHABLE_MESSAGE);
  }
  if (!res.ok) throw toHttpError(res.status, text);
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return body as T;
}

export function fmtTime(sec: number | null | undefined): string {
  if (!sec) return "—";
  return new Date(sec * 1000).toLocaleString("ko-KR", { hour12: false });
}
