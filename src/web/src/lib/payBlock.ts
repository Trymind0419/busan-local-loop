// 결제가 막혔을 때 팝업 문구 (ADR-016 #7). 서버 오류 코드(http.ts ErrorCode) 전부와 화면 전용 경우를 한 곳에 둔다.
// 문구 규칙: 쉬운 말, 사과하지 않는다, 무엇을 하면 되는지를 끝(action)에. 금액은 화면 표기 규칙(13,000원).
// 브라우저·서버 공용 (서버 모듈은 타입만 가져온다).
import type { ErrorCode } from "@/lib/server/http";
import type { LastAttempt } from "@/lib/types";
import { SERVER_UNREACHABLE, won } from "@/lib/client/util";
import { ISSUED_TIMEOUT_SEC } from "@/lib/payWatch";

export type Viewer = "merchant" | "tourist";

export interface BlockCopy {
  /** 무엇이 막혔는지 한 줄 */
  title: string;
  /** 숫자·근거 (없으면 null) */
  facts: string | null;
  /** 어떻게 하면 되는지 */
  action: string;
  tone: "bad" | "warn";
  /** 오류 코드 또는 화면 전용 키 (팝업 아래 작게) */
  code: string;
}

type Details = Record<string, unknown>;
type CopyFn = (d: Details, v: Viewer, message: string) => Omit<BlockCopy, "code">;

const n = (d: Details, k: string): number | null => (typeof d[k] === "number" && Number.isFinite(d[k]) ? (d[k] as number) : null);
const s = (d: Details, k: string): string | null => (typeof d[k] === "string" ? (d[k] as string) : null);
const sol = (lamports: number) => `${(lamports / 1e9).toLocaleString("ko-KR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} SOL`;
const again = (v: Viewer) => (v === "merchant" ? "다시 찍어 달라고 해 주세요" : "다시 결제해 주세요");
const clock = (sec: number) => {
  const d = new Date(sec * 1000);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join(":");
};

/** 서버 오류 코드 → 팝업 문구. Record<ErrorCode, …>라 코드가 늘면 타입 검사에서 걸린다 (테스트도 본다). */
export const PAY_BLOCK_COPY: Record<ErrorCode, CopyFn> = {
  INSUFFICIENT_TOKEN: (d, v) => {
    const bal = n(d, "balance");
    const amt = n(d, "amount");
    return {
      title: v === "merchant" ? "손님 지갑의 결제 토큰이 모자랍니다" : "지갑의 결제 토큰이 모자랍니다",
      facts: bal !== null && amt !== null ? `잔액 ${won(bal)} < 결제 ${won(amt)} (${won(amt - bal)} 부족)` : null,
      action: v === "merchant" ? "금액을 줄여 새 QR을 만들거나, 손님 지갑을 채운 뒤 다시 찍어 달라고 해 주세요" : "지갑을 채우거나, 가게에 금액을 줄인 새 QR을 요청해 주세요",
      tone: "bad",
    };
  },
  INSUFFICIENT_SOL: (d, v) => {
    const need = n(d, "required_lamports");
    const bal = n(d, "balance_lamports");
    return {
      title: v === "merchant" ? "손님 지갑에 수수료용 devnet SOL이 모자랍니다" : "지갑에 수수료용 devnet SOL이 모자랍니다",
      facts: need !== null && bal !== null ? `필요 ${sol(need)} · 잔액 ${sol(bal)}` : null,
      action: `지갑에 devnet SOL을 받은 뒤(faucet.solana.com) ${again(v)}`,
      tone: "bad",
    };
  },
  NO_TOKEN_ACCOUNT: (d, v) => ({
    title: v === "merchant" ? "손님 지갑에 결제 토큰 계좌가 없습니다" : "지갑에 결제 토큰 계좌가 없습니다",
    facts: s(d, "token_account") ? `찾은 계좌 주소 ${s(d, "token_account")} (아직 만들어지지 않음)` : "이 지갑은 결제 토큰을 한 번도 받은 적이 없습니다",
    action: v === "merchant" ? "결제 토큰을 받은 관광객 지갑으로 다시 찍어 달라고 해 주세요" : "결제 토큰을 받은 지갑으로 바꿔 주세요",
    tone: "bad",
  }),
  ORDER_EXPIRED: (d, v) => {
    const at = n(d, "expires_at");
    return {
      title: "주문이 만료됐습니다",
      facts: at !== null ? `만료 시각 ${clock(at)}` : null,
      action: v === "merchant" ? "새 QR을 만들어 주세요" : "가게에 새 QR을 요청해 주세요",
      tone: "warn",
    };
  },
  ORDER_ALREADY_PAID: (_d, v) => ({
    title: "이미 결제된 주문입니다",
    facts: "같은 주문은 한 번만 결제됩니다",
    action: v === "merchant" ? "영수증을 확인하세요. 새 결제는 새 QR로 받습니다" : "영수증을 확인하세요",
    tone: "warn",
  }),
  SELF_PAYMENT: (_d, v) => ({
    title: "가게 지갑으로는 자기 가게에 결제할 수 없습니다",
    facts: null,
    action: v === "merchant" ? "관광객 지갑으로 바꿔서 다시 찍어 달라고 해 주세요" : "관광객 지갑으로 바꿔 주세요",
    tone: "bad",
  }),
  REWARD_UNAVAILABLE: (d, v) => {
    const vault = n(d, "vault_balance");
    const fee = n(d, "required_ad_fee");
    return {
      title: "가게 금고 광고비가 모자라 이번 결제에는 보상이 없습니다",
      facts: vault !== null && fee !== null ? `금고 ${won(vault)} < 이번 광고비 ${won(fee)}` : null,
      action:
        v === "merchant"
          ? "보상 없이 결제할 수 있습니다: '웹 결제 QR'로 찍어 '보상 없이 결제'를 누르게 하거나, 금고에 예치한 뒤 다시 찍어 달라고 해 주세요"
          : "'보상 없이 결제'를 누르면 보상 없이 결제됩니다",
      tone: "warn",
    };
  },
  WALLET_MISMATCH: (d) => ({
    title: "연결한 지갑이 이 가게 지갑과 다릅니다",
    facts: s(d, "expected") ? `가게 지갑 ${s(d, "expected")}` : null,
    action: "가게 지갑으로 바꾸거나, 시연 준비 상태(데모 서명에서 고른 지갑)를 확인해 주세요",
    tone: "bad",
  }),
  MERCHANT_NOT_FOUND: () => ({
    title: "등록되지 않은 가게입니다",
    facts: "시연 데이터를 다시 시드해 가게 목록이 바뀌었을 수 있습니다",
    action: "화면을 새로 고치고 새 QR을 만들어 주세요",
    tone: "bad",
  }),
  ORDER_NOT_FOUND: (_d, v) => ({
    title: "이 서버에 없는 주문입니다",
    facts: "다른 서버에서, 또는 시연 리셋 전에 만든 QR일 수 있습니다",
    action: v === "merchant" ? "이 화면에서 새 QR을 만들어 주세요" : "가게에 새 QR을 요청해 주세요",
    tone: "bad",
  }),
  VAULT_NOT_FOUND: () => ({
    title: "가게 금고가 아직 없습니다",
    facts: "금고에 한 번 예치해야 주문을 받을 수 있습니다",
    action: "가게 화면에서 먼저 예치해 주세요",
    tone: "bad",
  }),
  COURSE_NOT_FOUND: () => ({
    title: "고른 코스를 찾지 못했습니다",
    facts: "시연 데이터가 바뀌었을 수 있습니다",
    action: "코스를 다시 고른 뒤 결제해 주세요",
    tone: "bad",
  }),
  CREATOR_NOT_FOUND: () => ({
    title: "코스 제작자를 찾지 못했습니다",
    facts: "시연 데이터(시드)가 덜 준비됐을 수 있습니다",
    action: "시연 준비 상태(시드·배치 파일)를 확인해 주세요",
    tone: "bad",
  }),
  DEMO_DISABLED: () => ({
    title: "데모 기능이 꺼져 있습니다",
    facts: "서버가 DEMO_MODE=false로 켜져 있습니다",
    action: "Phantom으로 결제하거나, 서버를 DEMO_MODE=true로 다시 켜 주세요",
    tone: "bad",
  }),
  DEMO_LOCAL_ONLY: () => ({
    title: "데모 서명은 촬영 PC 화면에서만 됩니다",
    facts: "터널(https) 주소로 연 화면에서는 데모 키를 쓰지 않습니다",
    action: "촬영 PC에서 localhost로 연 화면에서 하거나, Phantom으로 결제해 주세요",
    tone: "bad",
  }),
  RPC_ERROR: (_d, v) => ({
    title: "devnet 네트워크가 응답하지 않습니다",
    facts: "서버가 블록체인 상태를 읽지 못했습니다",
    action: `잠시 뒤 ${again(v)}`,
    tone: "warn",
  }),
  INTERNAL: (_d, v, message) => ({
    title: "서버가 결제 요청을 처리하지 못했습니다",
    facts: message ? message.slice(0, 120) : null,
    action: `잠시 뒤 ${again(v)}. 계속되면 서버 로그를 확인해 주세요`,
    tone: "bad",
  }),
  INVALID_REQUEST: (d, v) => ({
    title: "결제 요청 형식이 맞지 않습니다",
    facts: s(d, "field") === "account" ? "지갑 주소를 읽지 못했습니다" : s(d, "field") ? `잘못된 항목: ${s(d, "field")}` : null,
    action: `잠시 뒤 ${again(v)}`,
    tone: "warn",
  }),
};

/**
 * 서버나 devnet 중계(/api/rpc)에 닿지 못했을 때 (게이트웨이 HTML 502, fetch 실패, 중계 502·429).
 * 체인의 거절과 구분하고, 서버 오류 원문(HTML·RPC 주소)은 싣지 않는다 (4c 검수 🔴2).
 */
export function unreachableCopy(v: Viewer): BlockCopy {
  return {
    title: "서버에 잠시 연결할 수 없습니다",
    facts: "결제 서버나 devnet 중계가 응답하지 않았습니다. 프로그램이 거절한 것은 아닙니다",
    action: v === "merchant" ? `잠시 뒤 ${again(v)}` : "잠시 뒤 다시 결제해 주세요. 그사이 결제가 확인되면 이 화면이 영수증으로 바뀝니다",
    tone: "warn",
    code: SERVER_UNREACHABLE,
  };
}

/** 오류 코드 + details → 팝업 문구. 모르는 코드(HTTP_500 등)는 서버 문구를 그대로 쓴다. */
export function payBlockCopy(code: string, details: Details = {}, viewer: Viewer = "merchant", message = ""): BlockCopy {
  const fn = (PAY_BLOCK_COPY as Record<string, CopyFn | undefined>)[code];
  if (fn) return { ...fn(details, viewer, message), code };
  if (code === SERVER_UNREACHABLE) return unreachableCopy(viewer); // 화면 전용 코드 (lib/client/util.ts api())
  return {
    title: "결제가 진행되지 않았습니다",
    facts: message ? message.slice(0, 120) : null,
    action: `잠시 뒤 ${again(viewer)}`,
    tone: "bad",
    code,
  };
}

/** 가게 화면: last_attempt가 거절이면 팝업 문구, 아니면 null. */
export function attemptCopy(a: LastAttempt | null | undefined): BlockCopy | null {
  if (!a || a.kind !== "rejected" || !a.code) return null;
  const c = payBlockCopy(a.code, a.details, "merchant", a.message);
  return a.account ? { ...c, facts: c.facts ? `${c.facts} · 손님 지갑 ${a.account}` : `손님 지갑 ${a.account}` } : c;
}

/** 손님 휴대폰에 거래가 뜬 뒤 60초 동안 온체인 기록이 없을 때 (ADR-016 #5, 판단은 payWatch.ts). */
export function issuedTimeoutCopy(): BlockCopy {
  return {
    title: `손님 휴대폰에 결제 내용이 뜬 지 ${ISSUED_TIMEOUT_SEC}초가 지났지만 결제가 기록되지 않았습니다`,
    facts: "서버는 거래를 보냈고, 아직 온체인 주문 기록이 없습니다",
    action: "휴대폰에서 승인했는지, Phantom이 Devnet(Testnet Mode)인지, 지갑에 수수료용 SOL이 있는지 확인해 주세요",
    tone: "warn",
    code: "NOT_CONFIRMED",
  };
}

/** 만든 QR의 Solana Pay 주소가 https가 아닐 때 (휴대폰 지갑이 열지 못한다). */
export function insecureQrCopy(solanaPayUrl: string): BlockCopy {
  const target = solanaPayUrl.replace(/^solana:/, "");
  let origin = target;
  try {
    origin = new URL(target).origin;
  } catch {
    /* 그대로 */
  }
  return {
    title: "이 QR은 휴대폰에서 열 수 없습니다",
    facts: `QR 주소가 https가 아닙니다 (${origin})`,
    action: "터널을 켜고 PUBLIC_BASE_URL로 웹을 다시 켜세요. PC 화면에서만 시연한다면 닫아도 됩니다",
    tone: "warn",
    code: "QR_NOT_HTTPS",
  };
}

/** 관광객 웹 결제: 프로그램·지갑 거절(TxFailure) → 팝업 문구. 팝업이 아닌 경우(취소·예산 부족·blockhash 재시도)는 null. */
export function txFailureCopy(f: { kind: string; text: string; code: number | null }): BlockCopy | null {
  const byKind: Record<string, ErrorCode> = {
    expired: "ORDER_EXPIRED",
    already_paid: "ORDER_ALREADY_PAID",
    self: "SELF_PAYMENT",
    no_sol: "INSUFFICIENT_SOL",
    no_token: "INSUFFICIENT_TOKEN",
  };
  if (f.kind === "user_rejected" || f.kind === "budget" || f.kind === "blockhash") return null;
  if (f.kind === "unreachable") return unreachableCopy("tourist"); // 연결 실패는 "프로그램이 거절" 팝업으로 보이지 않는다
  const mapped = byKind[f.kind];
  if (mapped) {
    const c = payBlockCopy(mapped, {}, "tourist");
    return { ...c, facts: c.facts ?? (f.code ? `프로그램 오류 ${f.code}` : null) };
  }
  return {
    title: f.kind === "wallet_changed" ? "지갑이 거래 내용을 바꿔 보내지 않았습니다" : "프로그램이 이 거래를 거절했습니다",
    facts: f.code ? `${f.text} (오류 ${f.code})` : f.text,
    action: "내용을 확인하고 다시 결제해 주세요",
    tone: "bad",
    code: f.code ? `TX_${f.code}` : `TX_${f.kind.toUpperCase()}`,
  };
}

