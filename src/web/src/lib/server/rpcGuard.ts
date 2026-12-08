// /api/rpc의 simulateTransaction 중계 범위 (reads §0, solana_pay §6).
// 웹 결제 화면의 "결제 시도 (거절 확인용)"만 쓰므로:
//   ① 시연 스위치(DEMO_SKIP_PRECHECK)가 켜졌을 때만,
//   ② 서버가 방금 발급한 결제 거래(order_attestations.message_sha256)만,
//   ③ 설정은 요청 값을 버리고 서버 값(sigVerify false · replaceRecentBlockhash false)으로 덮어써서 upstream에 보낸다.
import { createHash } from "node:crypto";

export const SIM_MAX_TX_CHARS = 2_000;
/** 발급 뒤 이 시간 안의 결제 거래만 (데모 서명 보조의 발급 유효 시간과 같다, demo.ts). */
export const SIM_ISSUED_TTL_SEC = 120;
/** upstream에 실제로 보내는 설정. 요청의 값은 쓰지 않는다. */
export const SIM_FORCED_CONFIG = Object.freeze({
  encoding: "base64",
  sigVerify: false,
  replaceRecentBlockhash: false,
  commitment: "confirmed",
} as const);
// 요청에 있어도 되는 키 (web3.js가 붙이는 것). 값은 encoding만 보고 나머지는 덮어쓴다. accounts 등은 거절.
const SIM_CONFIG_KEYS = new Set(["encoding", "sigVerify", "replaceRecentBlockhash", "commitment", "minContextSlot"]);
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** 직렬화된 거래(서명 칸 포함)에서 메시지 바이트를 꺼낸다: shortvec 서명 수 + 64바이트 × 서명 수 뒤가 메시지다. */
export function wireMessageBytes(tx: Uint8Array): Uint8Array | null {
  let n = 0;
  let i = 0;
  for (let shift = 0; ; shift += 7) {
    if (i >= tx.length || i >= 3) return null;
    const b = tx[i++];
    n |= (b & 0x7f) << shift;
    if (!(b & 0x80)) break;
  }
  const start = i + 64 * n;
  if (n < 1 || start >= tx.length) return null;
  return tx.subarray(start);
}

export const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export type SimCheck =
  | { ok: true; params: [string, typeof SIM_FORCED_CONFIG]; messageSha256: string }
  | { ok: false; code: number; message: string };

/**
 * simulateTransaction 요청 하나를 검사하고 upstream에 보낼 params를 만든다.
 * `isIssued(sha)`는 이 메시지 해시가 서버가 방금 발급한 결제 거래인지 답한다 (route가 DB로 확인).
 */
export function checkSimulate(params: unknown, opts: { enabled: boolean; isIssued: (messageSha256: string) => boolean }): SimCheck {
  const bad = (message: string): SimCheck => ({ ok: false, code: -32602, message: `인자 오류: ${message}` });
  if (!opts.enabled) return { ok: false, code: -32601, message: "허용되지 않은 메서드: simulateTransaction (시연 스위치가 꺼져 있습니다)" };
  if (!Array.isArray(params) || params.length < 1 || params.length > 2) return bad("params는 1~2개 배열");
  const [tx, cfg] = params as [unknown, unknown];
  if (typeof tx !== "string" || tx.length > SIM_MAX_TX_CHARS || !BASE64.test(tx)) return bad("거래 문자열(base64, 2,000자 이하)");
  if (params.length === 2) {
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return bad("설정은 객체");
    if (!Object.keys(cfg).every((k) => SIM_CONFIG_KEYS.has(k))) return bad("허용되지 않은 시뮬레이션 설정");
    const enc = (cfg as Record<string, unknown>).encoding;
    if (enc !== undefined && enc !== "base64") return bad("encoding은 base64");
  }
  const msg = wireMessageBytes(Buffer.from(tx, "base64"));
  if (!msg) return bad("거래 형식");
  const sha = sha256Hex(msg);
  if (!opts.isIssued(sha)) return bad("서버가 방금 발급한 결제 거래만 시뮬레이션합니다");
  return { ok: true, params: [tx, { ...SIM_FORCED_CONFIG }], messageSha256: sha };
}
