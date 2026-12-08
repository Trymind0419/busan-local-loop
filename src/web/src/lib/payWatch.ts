// 가게 QR 패널의 주문 지켜보기 (ADR-016 #5, Codex 4f 🔴 수정). React와 무관한 순수 함수라 테스트로 순서를 검증한다.
// - 같은 주문에서 한 번 paid(영수증)를 보면 그 응답을 고정한다. 늦게 도착한 pending 응답이 영수증을 되돌리지 않는다.
// - 결제 시도는 seq가 커질 때만 새 시도로 본다 (옛 응답의 시도는 버린다).
// - 60초 확인 팝업은 (주문 번호, 시도 seq)에 묶인다. 그 seq가 최신 시도이고 issued이며, 주문이 아직 결제 전·유효할 때만 뜬다.
import type { LastAttempt, OrderResponse } from "@/lib/types";

/** 손님 휴대폰에 거래가 뜬 뒤 이 시간 동안 온체인 기록이 없으면 확인 팝업. */
export const ISSUED_TIMEOUT_SEC = 60;

export interface OrderWatch {
  orderId: string;
  /** 마지막으로 반영한 응답 */
  latest: OrderResponse | null;
  /** paid 응답 (영수증 포함). 한 번 채워지면 pending으로 돌아가지 않고, 이후 paid 응답으로만 갱신된다 (mergePaid) */
  paid: OrderResponse | null;
  /** 처리한 가장 큰 시도 번호 */
  seq: number;
  /** 최신 시도가 issued면 그 시도 (화면이 처음 본 시각부터 60초를 잰다). 최신 시도가 거절이면 null */
  issued: { seq: number; seenAt: number; account: string | null } | null;
  /** 60초 팝업을 이미 띄운 시도 번호 (시도마다 한 번) */
  timeoutShownSeq: number;
}

export type WatchEvent = { type: "attempt"; attempt: LastAttempt };

export function newWatch(orderId: string): OrderWatch {
  return { orderId, latest: null, paid: null, seq: 0, issued: null, timeoutShownSeq: 0 };
}

/** 폴링 응답 하나를 반영한다. 다른 주문의 응답은 무시한다. 새 시도(seq 증가)면 이벤트를 낸다. */
export function applyResponse(w: OrderWatch, r: OrderResponse, nowSec: number): { watch: OrderWatch; events: WatchEvent[] } {
  if (r.order.order_id !== w.orderId) return { watch: w, events: [] };
  const next: OrderWatch = { ...w, latest: r };
  // paid는 pending으로 되돌리지 않는다. 이후의 paid 응답은 영수증을 갱신한다 — 서버는 서명 조회가 늦으면 paid를 먼저 주고
  // tx_signature·explorer_url·vault_balance_after를 다음 조회에서 채운다 (orders §3.1, Codex 4f 재검수 🔴).
  if (r.order.status === "paid" && r.receipt) next.paid = next.paid ? mergePaid(next.paid, r) : r;
  const events: WatchEvent[] = [];
  const a = r.last_attempt;
  if (a && a.seq > w.seq) {
    next.seq = a.seq;
    next.issued = a.kind === "issued" ? { seq: a.seq, seenAt: nowSec, account: a.account } : null;
    events.push({ type: "attempt", attempt: a });
  }
  return { watch: next, events };
}

/** 같은 주문의 paid 응답 둘을 합친다: 새 응답을 쓰되, 영수증에서 이미 값이 있던 필드를 null로 덮어쓰지 않는다. */
export function mergePaid(prev: OrderResponse, r: OrderResponse): OrderResponse {
  const filled = Object.fromEntries(Object.entries(r.receipt ?? {}).filter(([, v]) => v !== null && v !== undefined));
  return { ...r, receipt: { ...prev.receipt!, ...filled } as NonNullable<OrderResponse["receipt"]> };
}

/** 화면에 쓸 응답: paid를 봤으면 그것(이후 paid로 갱신됨), 아니면 마지막 응답. */
export function viewOf(w: OrderWatch | null): OrderResponse | null {
  return w ? (w.paid ?? w.latest) : null;
}

/** 주문 상태 (paid 고정, 만료는 시각으로 계산). 응답이 아직 없으면 null. */
export function statusOf(w: OrderWatch | null, nowSec: number): "pending" | "paid" | "expired" | null {
  const v = viewOf(w);
  if (!v) return null;
  if (w!.paid) return "paid";
  if (v.order.status === "expired" || nowSec > v.order.expires_at) return "expired";
  return v.order.status;
}

/** 이 시도의 60초 팝업이 아직 맞는가: 그 seq가 최신 시도이고 issued이며, 주문이 결제 전·만료 전이다. */
export function timeoutValid(w: OrderWatch | null, seq: number, nowSec: number): boolean {
  if (!w || w.paid) return false;
  if (w.seq !== seq || !w.issued || w.issued.seq !== seq) return false;
  return statusOf(w, nowSec) === "pending";
}

/** 지금 60초 팝업을 띄워야 하면 그 시도 번호, 아니면 null. */
export function timeoutDue(w: OrderWatch | null, nowSec: number): number | null {
  if (!w?.issued) return null;
  const seq = w.issued.seq;
  if (w.timeoutShownSeq >= seq) return null;
  if (nowSec - w.issued.seenAt < ISSUED_TIMEOUT_SEC) return null;
  return timeoutValid(w, seq, nowSec) ? seq : null;
}

/** 60초 팝업을 띄웠다고 표시한다. */
export function markTimeoutShown(w: OrderWatch, seq: number): OrderWatch {
  return { ...w, timeoutShownSeq: Math.max(w.timeoutShownSeq, seq) };
}
