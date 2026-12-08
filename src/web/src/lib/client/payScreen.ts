// 관광객 웹 결제 화면(/tourist/pay/[orderId])의 상태 전환 (PayView.tsx의 useReducer).
// 조회 결과·결제 시도 결과가 어떤 순서로 도착해도 같은 결론이 나도록 한 곳에서 정한다 (ADR-018 #2):
// - 주문이 결제 확인되면(영수증) 화면은 결제 완료 쪽으로 가고 되돌아가지 않는다.
// - 확인 **전에 시작한** 작업(전송·시뮬레이션·데모 서명)이 확인 뒤에 실패하면 상태·팝업을 바꾸지 않는다 (이유만 기록).
// - 확인 **뒤에 새로 시작한** 거절 확인의 연결 실패는 팝업을 연다 (ADR-018 #3). 영수증 화면은 그대로이고 자동으로 닫지 않는다.
// - 확인된 영수증이 이 화면이 서명한 거래의 것이면 결제 시도에서 열린 팝업을 닫는다.
import { payBlockCopy, txFailureCopy, type BlockCopy } from "@/lib/payBlock";
import type { OrderResponse } from "@/lib/types";
import { isTxFailure } from "./chain";
import { addSent, isConfirmed, isMyReceipt, keepConfirmed, markRejected, type SentTx } from "./payOutcome";
import { HttpError, SERVER_UNREACHABLE } from "./util";

export type Phase =
  | { name: "loading" }
  | { name: "ready" }
  | { name: "signing"; note?: string; detail?: string }
  | { name: "submitted"; sig: string }
  | { name: "unconfirmed"; sig: string } // 확인 제한 시간이 지났다 — 실패가 아니라 결과를 아직 모른다 (ADR-018 #1)
  | { name: "paid" }
  | { name: "no_reward_offer"; reason: string }
  | { name: "rejected"; text: string; retry: boolean };

export interface PayScreen {
  data: OrderResponse | null;
  phase: Phase;
  notice: string | null;
  /** 결제 막힘 팝업 (ADR-016) */
  block: BlockCopy | null;
  /** 지금 팝업이 결제 확인 뒤에 새로 시작한 거절 확인에서 열렸는지. 이런 팝업은 영수증이 와도 자동으로 닫지 않는다 */
  blockAfterPaid: boolean;
  /** 이 화면에서 마지막으로 누른 결제가 막힌 이유. 기존 영수증과 구분해 보일 때 쓴다 */
  lastReject: string | null;
  /** 이 화면이 서명한 거래 (payOutcome.ts) */
  sent: readonly SentTx[];
}

export type PayEvent =
  /** 주문 조회 결과 (순서가 맞는 것만) */
  | { type: "loaded"; order: OrderResponse }
  /** 결제 버튼: 안내·팝업·막힌 이유를 지우고 서명 단계로 */
  | { type: "start"; note?: string }
  /** 진행 중 상태 전환 (서명 내용 표시, 전송됨, 확인 시간 초과, 조건 바뀜 등) */
  | { type: "phase"; phase: Phase; notice?: string | null }
  /** 결제 시도 실패: 화면 상태 + 팝업 + 막힌 이유 */
  | { type: "fail"; phase: Phase; block?: BlockCopy | null; lastReject?: string | null }
  /**
   * 팝업 열기·닫기(null). 거절 확인(시뮬레이션)의 연결 실패가 연다. startedAfterPaid는 그 거절 확인을 시작할 때
   * 결제가 이미 확인돼 있었는지 (확인 전에 시작한 것의 늦은 실패는 무시하고, 확인 뒤 새로 시작한 것은 연다).
   */
  | { type: "block"; block: BlockCopy | null; startedAfterPaid?: boolean }
  | { type: "notice"; notice: string | null }
  /** 거래에 서명함 (보내기 전) */
  | { type: "signed"; sig: string; wallet: string }
  /** 전송이 확실히 거절됨 (preflight·프로그램) */
  | { type: "sendRejected"; sig: string };

export const initialPayScreen: PayScreen = {
  data: null,
  phase: { name: "loading" },
  notice: null,
  block: null,
  blockAfterPaid: false,
  lastReject: null,
  sent: [],
};

const EXPIRED: Phase = { name: "rejected", text: "주문이 만료되었습니다. 가게에서 새 주문을 만들어 주세요", retry: false };
const NO_REWARD: Phase = { name: "no_reward_offer", reason: "광고 예산 부족 — 보상 없음" };

/** 조회 결과로 화면 상태를 정한다 (진행 중인 서명·전송은 건드리지 않는다). */
function onLoaded(s: PayScreen, order: OrderResponse): PayScreen {
  const data = keepConfirmed(s.data, order);
  const p = s.phase.name;
  if (isConfirmed(data)) return { ...s, data, phase: { name: "paid" } };
  if (p === "signing" || p === "submitted" || p === "paid") return { ...s, data };
  if (data.order.status === "expired") return { ...s, data, phase: EXPIRED };
  if (p === "rejected" || p === "unconfirmed") return { ...s, data };
  if (p === "no_reward_offer") {
    // 무보상 제안 중에 예산이 회복되었거나 코스 밖이 되면 제안을 거두고 바뀐 조건으로 다시 승인받는다 (ADR-015 #4).
    const st = data.reward_preview?.status;
    if (st === "reward" || st === "off_course") {
      return {
        ...s,
        data,
        phase: { name: "ready" },
        notice:
          st === "reward"
            ? "광고 예산이 다시 충분해져 보상 결제로 바뀌었습니다. 아래 내용을 확인하고 결제해 주세요"
            : "코스 밖 결제로 바뀌었습니다. 아래 내용을 확인하고 결제해 주세요",
      };
    }
    return { ...s, data };
  }
  if (data.reward_preview?.status === "budget_short") return { ...s, data, phase: NO_REWARD };
  if (p === "loading") return { ...s, data, phase: { name: "ready" } };
  return { ...s, data };
}

function step(s: PayScreen, e: PayEvent): PayScreen {
  const done = isConfirmed(s.data); // 이미 결제 확인된 주문: 결제 시도 쪽 전환은 받지 않는다
  switch (e.type) {
    case "loaded":
      return onLoaded(s, e.order);
    case "start":
      if (done) return s;
      return { ...s, notice: null, block: null, blockAfterPaid: false, lastReject: null, phase: { name: "signing", note: e.note } };
    case "phase":
      if (done) return s;
      return { ...s, phase: e.phase, notice: e.notice === undefined ? s.notice : e.notice };
    case "fail":
      // 확인된 뒤 늦게 온 실패는 이유만 남긴다 (기존 영수증 문구에 쓰일 수 있다). 완료 화면·팝업은 그대로.
      if (done) return e.lastReject === undefined ? s : { ...s, lastReject: e.lastReject };
      return {
        ...s,
        phase: e.phase,
        ...(e.block === undefined ? {} : { block: e.block, blockAfterPaid: false }), // 결제 시도에서 연 팝업
        lastReject: e.lastReject === undefined ? s.lastReject : e.lastReject,
      };
    case "block":
      if (!e.block) return { ...s, block: null, blockAfterPaid: false };
      // 확인 전에 시작한 거절 확인이 확인 뒤에 실패한 것: 늦은 실패라 무시한다
      if (done && !e.startedAfterPaid) return s;
      // 확인 뒤에 새로 시작한 거절 확인: 연결 팝업을 연다. 영수증·완료 상태는 그대로다
      return { ...s, block: e.block, blockAfterPaid: done && Boolean(e.startedAfterPaid) };
    case "notice":
      return { ...s, notice: e.notice };
    case "signed":
      return { ...s, sent: addSent(s.sent, e.sig, e.wallet) };
    case "sendRejected":
      return { ...s, sent: markRejected(s.sent, e.sig) };
  }
}

/**
 * 상태 전환. 전환 뒤 확인된 영수증이 이 화면의 거래면 결제 시도에서 열린 팝업(확인 전에 열린 것)을 닫는다.
 * 확인 뒤에 새로 시작한 거절 확인의 팝업은 사람이 닫을 때까지 둔다.
 */
export function payScreenReducer(s: PayScreen, e: PayEvent): PayScreen {
  const n = step(s, e);
  if (n.block && !n.blockAfterPaid && isConfirmed(n.data) && isMyReceipt(n.data?.receipt ?? null, n.sent)) return { ...n, block: null };
  return n;
}

/**
 * 거절 확인(시뮬레이션)이 실패했을 때 결과 칸 문구와 팝업. 연결 실패(RPC 중계·서버에 닿지 못함)는 연결 문구 + 공통 연결 팝업,
 * 프로그램 거절은 "프로그램이 거절함: …"과 오류 번호(팝업 없음), 그 밖은 오류 문구 그대로 (ADR-018 #3).
 */
export function probeFailureView(e: unknown): { text: string; code?: number | null; block: BlockCopy | null } {
  if (isTxFailure(e) && e.kind === "unreachable") return { text: e.text, block: txFailureCopy(e) };
  if (e instanceof HttpError && e.code === SERVER_UNREACHABLE) return { text: e.message, block: payBlockCopy(e.code, e.details, "tourist", e.message) };
  if (isTxFailure(e)) return { text: `프로그램이 거절함: ${e.text}`, code: e.code, block: null };
  return { text: (e as Error).message, block: null };
}

/**
 * "아직 확정 소식이 없어요"에서 다시 결제를 보일지. 마지막 응답의 pending만 보지 않고, 화면이 계산한 남은 시간이 0이면 숨긴다
 * (조회가 끊긴 동안 만료 시각이 지난 경우). 주문 조회는 계속한다.
 */
export const canPayAgain = (order: { status: string; expires_at: number } | null | undefined, nowSec: number): boolean =>
  order?.status === "pending" && order.expires_at - nowSec > 0;

/** 지금 보이는 영수증이 이 화면이 보낸 결제의 것인지 ("결제 완료" / "기존 영수증"). */
export const isMinePaid = (s: PayScreen): boolean => isMyReceipt(s.data?.receipt ?? null, s.sent);
