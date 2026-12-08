// 결제 화면(/tourist/pay)이 영수증을 "이 화면이 보낸 결제"(결제 완료)로 볼지, "기존 영수증"으로 볼지 정한다 (4c 검수 🔴1).

/** 이 화면이 체인에 보냈거나, 보냈는지 모르는(전송 응답이 끊긴) 거래. */
export interface SentTx {
  sig: string;
  wallet: string;
}

/**
 * 영수증이 이 화면이 보낸 거래의 것인지.
 * - 영수증 서명이 있으면: 이 화면이 보낸 거래 서명 중 하나와 같을 때만. 같으면 확인 시간 초과·뒤이은 거절이 있었어도 성공이 우선이다.
 * - 서명이 아직 비어 있으면: 이 화면이 실제로 보낸 기록이 있고 그 지갑이 영수증의 지갑과 같을 때만 임시로.
 *   서명이 채워지면 위 규칙으로 다시 본다 (화면이 그릴 때마다 다시 계산한다).
 * - 이 화면에서 보낸 적이 없으면(다시 연 주문, 다른 기기에서 끝난 주문) 같은 지갑이어도 기존 영수증이다.
 */
export function isMyReceipt(receipt: { tx_signature: string | null; tourist: string } | null, sent: readonly SentTx[]): boolean {
  if (!receipt || sent.length === 0) return false;
  if (receipt.tx_signature) return sent.some((s) => s.sig === receipt.tx_signature);
  return sent.some((s) => s.wallet === receipt.tourist);
}

/** 보낸 거래 기록에 하나 더한다 (같은 서명은 한 번만). */
export function addSent(list: readonly SentTx[], sig: string, wallet: string): readonly SentTx[] {
  return list.some((s) => s.sig === sig) ? list : [...list, { sig, wallet }];
}
