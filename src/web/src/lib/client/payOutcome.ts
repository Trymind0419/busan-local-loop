// 결제 화면(/tourist/pay)이 영수증을 "이 화면이 보낸 결제"(결제 완료)로 볼지, "기존 영수증"으로 볼지 정한다 (ADR-018 #2).
import type { OrderResponse } from "@/lib/types";

/** 이 화면이 서명한 거래. 서명하자마자(보내기 전에) 기록한다. 전송이 확실히 거절됐으면 rejected. */
export interface SentTx {
  sig: string;
  wallet: string;
  /** 전송 단계에서 확실히 거절됨(preflight·프로그램 거절). 체인에 닿지 않았다. 연결이 끊겨 결과를 모르면 거절이 아니다 */
  rejected?: boolean;
}

/**
 * 영수증이 이 화면이 보낸 거래의 것인지.
 * - 영수증 서명이 있으면: 이 화면이 서명한 거래 서명 중 하나와 같을 때만. 같으면 확인 시간 초과·뒤이은 거절이 있었어도 성공이 우선이다.
 * - 서명이 아직 비어 있으면: 이 화면이 실제로 보낸(거절되지 않은) 기록이 있고 그 지갑이 영수증의 지갑과 같을 때만 임시로.
 *   서명이 채워지면 위 규칙으로 다시 본다 (화면이 그릴 때마다 다시 계산한다).
 * - 이 화면에서 보낸 적이 없으면(다시 연 주문, 다른 기기에서 끝난 주문) 같은 지갑이어도 기존 영수증이다.
 */
export function isMyReceipt(receipt: { tx_signature: string | null; tourist: string } | null, sent: readonly SentTx[]): boolean {
  if (!receipt || sent.length === 0) return false;
  if (receipt.tx_signature) return sent.some((s) => s.sig === receipt.tx_signature);
  return sent.some((s) => !s.rejected && s.wallet === receipt.tourist);
}

/** 서명한 거래 기록에 하나 더한다 (같은 서명은 한 번만). */
export function addSent(list: readonly SentTx[], sig: string, wallet: string): readonly SentTx[] {
  return list.some((s) => s.sig === sig) ? list : [...list, { sig, wallet }];
}

/** 전송이 확실히 거절된 거래로 표시한다 (서명이 비어 있는 영수증의 임시 판단에서 뺀다). */
export function markRejected(list: readonly SentTx[], sig: string): readonly SentTx[] {
  return list.some((s) => s.sig === sig && !s.rejected) ? list.map((s) => (s.sig === sig ? { ...s, rejected: true } : s)) : list;
}

/** 주문이 결제 확인됐는지 (영수증까지 왔는지). */
export const isConfirmed = (d: OrderResponse | null | undefined): boolean => d?.order.status === "paid" && Boolean(d.receipt);

/**
 * 새 주문 조회 결과를 반영한다. 한 번 확인된 결제는 되돌리지 않는다 (ADR-018 #2):
 * 뒤에 온 응답이 paid가 아니거나 영수증이 비어 있으면 앞의 영수증을 유지한다. 새 영수증(서명이 채워진 것 등)은 받는다.
 */
export function keepConfirmed(prev: OrderResponse | null, next: OrderResponse): OrderResponse {
  if (!prev || !isConfirmed(prev) || isConfirmed(next)) return next;
  return { ...next, order: { ...next.order, status: "paid" }, receipt: prev.receipt };
}
