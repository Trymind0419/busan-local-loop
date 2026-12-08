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

/** 서버 API 호출. 오류 본문({error:{...}} 또는 Solana Pay의 {message, code})을 HttpError로 바꾼다. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    cache: "no-store",
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const b = (body ?? {}) as ApiErrorBody;
    const code = b.error?.code ?? b.code ?? `HTTP_${res.status}`;
    const message = b.error?.message ?? b.message ?? text.slice(0, 200) ?? res.statusText;
    throw new HttpError(res.status, code, message, b.error?.details ?? b.details ?? {});
  }
  return body as T;
}

export function fmtTime(sec: number | null | undefined): string {
  if (!sec) return "—";
  return new Date(sec * 1000).toLocaleString("ko-KR", { hour12: false });
}
