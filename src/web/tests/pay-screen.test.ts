// 결제 화면 상태 전환 (lib/client/payScreen.ts) — 4c 재검수 🔴1: 확인된 완료를 뒤이은 오류가 가리거나 되돌리지 않는다 (ADR-018 #2).
// PayView.tsx는 화면 상태·팝업·막힌 이유·서명한 거래를 모두 이 reducer로 바꾼다. 도착 순서별로 같은 결론이 나는지 본다.
// 실행: cd src/web && bun run test
import assert from "node:assert/strict";
import { test } from "node:test";
import { canPayAgain, initialPayScreen, isMinePaid, payScreenReducer, probeFailureView, type PayEvent, type PayScreen } from "@/lib/client/payScreen";
import { keepConfirmed } from "@/lib/client/payOutcome";
import type { TxFailure } from "@/lib/client/chain";
import { payBlockCopy, txFailureCopy } from "@/lib/payBlock";
import { HttpError, SERVER_UNREACHABLE, UNREACHABLE_MESSAGE } from "@/lib/client/util";
import type { OrderResponse } from "@/lib/types";

const ME = "TouristWallet111";
const SIG_A = "5firstTxSigAAAA";
const SIG_B = "5secondTxSigBBBB";
const NOW = 1_800_000_000;

function order(status: "pending" | "paid" | "expired", receipt: { tx_signature: string | null; tourist: string } | null = null): OrderResponse {
  return {
    order: { order_id: "1796000000000000", merchant_id: "merchant-a", merchant_name: "가게", amount: 3000, status, expires_at: NOW + 300, ttl_seconds: 300 },
    reward_preview: { status: "off_course", course_id: null, course_title: null, on_course: false, ad_fee: 0 },
    receipt: receipt ? { order_id: "1796000000000000", amount: 3000, ...receipt } : null,
    last_attempt: null,
  } as unknown as OrderResponse;
}
const paidBy = (sig: string | null, tourist = ME) => order("paid", { tx_signature: sig, tourist });

/** 사건을 차례로 넣고, 매 단계의 화면 상태 이름을 함께 돌려준다. */
function run(events: PayEvent[], from: PayScreen = initialPayScreen) {
  const phases: string[] = [];
  let s = from;
  for (const e of events) {
    s = payScreenReducer(s, e);
    phases.push(s.phase.name);
  }
  return { s, phases };
}

const alreadyPaidBlock = txFailureCopy({ kind: "already_paid", text: "이미 결제된 주문입니다", code: null });
const unreachableBlock = txFailureCopy({ kind: "unreachable", text: UNREACHABLE_MESSAGE, code: null });
const rejectedAlreadyPaid: PayEvent = { type: "fail", phase: { name: "rejected", text: "이미 결제된 주문입니다", retry: false }, block: alreadyPaidBlock, lastReject: "이미 결제된 주문입니다" };

/** 첫 거래 A를 보냈고 60초가 지나 "아직 확정 소식이 없어요"인 화면. */
const unconfirmedAfterA = run([
  { type: "loaded", order: order("pending") },
  { type: "start" },
  { type: "phase", phase: { name: "signing", detail: "가게 3,000원" } },
  { type: "signed", sig: SIG_A, wallet: ME },
  { type: "phase", phase: { name: "submitted", sig: SIG_A } },
  { type: "loaded", order: order("pending") },
  { type: "phase", phase: { name: "unconfirmed", sig: SIG_A } },
]).s;

test("준비: 첫 거래 뒤 시간 초과는 unconfirmed (실패 아님)", () => {
  assert.equal(unconfirmedAfterA.phase.name, "unconfirmed");
  assert.equal(unconfirmedAfterA.block, null);
  assert.equal(unconfirmedAfterA.lastReject, null);
});

test("① 다시 눌러 두 번째 거래가 'already in use'로 거절된 뒤 첫 거래가 확인되면: 결제 완료, 거절 팝업은 닫힌다", () => {
  const { s: rejected } = run(
    [{ type: "start" }, { type: "phase", phase: { name: "signing" } }, { type: "signed", sig: SIG_B, wallet: ME }, { type: "sendRejected", sig: SIG_B }, rejectedAlreadyPaid],
    unconfirmedAfterA,
  );
  assert.equal(rejected.phase.name, "rejected");
  assert.equal(rejected.block?.code, "ORDER_ALREADY_PAID", "확인 전에는 거절 팝업이 열린다");
  const { s } = run([{ type: "loaded", order: paidBy(SIG_A) }], rejected);
  assert.equal(s.phase.name, "paid");
  assert.equal(isMinePaid(s), true, "첫 거래 서명의 영수증 → 결제 완료");
  assert.equal(s.block, null, "확인된 영수증이 이 화면의 거래면 결제 시도 팝업을 닫는다");
});

test("①′ 두 번째 시도가 POST 단계에서 ORDER_ALREADY_PAID로 막힌 뒤 첫 거래가 확인돼도 같은 결론", () => {
  const httpReject: PayEvent = {
    type: "fail",
    phase: { name: "rejected", text: "이미 결제된 주문입니다", retry: false },
    block: payBlockCopy("ORDER_ALREADY_PAID", {}, "tourist", "이미 결제된 주문입니다"),
    lastReject: "이미 결제된 주문입니다",
  };
  const { s } = run([{ type: "start" }, httpReject, { type: "loaded", order: paidBy(SIG_A) }], unconfirmedAfterA);
  assert.equal(s.phase.name, "paid");
  assert.equal(isMinePaid(s), true);
  assert.equal(s.block, null);
});

test("② 첫 거래 확인이 두 번째 거절보다 먼저 오면: 한 번도 rejected로 돌아가지 않고 팝업도 열리지 않는다", () => {
  const { s, phases } = run(
    [
      { type: "start" },
      { type: "phase", phase: { name: "signing" } },
      { type: "signed", sig: SIG_B, wallet: ME },
      { type: "loaded", order: paidBy(SIG_A) }, // 첫 거래 확인
      { type: "sendRejected", sig: SIG_B },
      rejectedAlreadyPaid, // 두 번째 거래의 늦은 거절
      { type: "phase", phase: { name: "submitted", sig: SIG_B } }, // 늦은 진행 전환도 무시
      { type: "loaded", order: paidBy(SIG_A) },
    ],
    unconfirmedAfterA,
  );
  const afterPaid = phases.slice(phases.indexOf("paid"));
  assert.deepEqual([...new Set(afterPaid)], ["paid"], `확인 뒤 상태: ${phases.join(" → ")}`);
  assert.equal(isMinePaid(s), true);
  assert.equal(s.block, null);
});

test("③ 전송 응답이 HTML 502로 끊긴 뒤 같은 서명의 영수증이 오면: 결제 완료, 연결 팝업은 닫힌다", () => {
  const { s: cut } = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "signed", sig: SIG_A, wallet: ME }, // 서명하자마자 기록 (보내기 전)
    { type: "fail", phase: { name: "rejected", text: UNREACHABLE_MESSAGE, retry: true }, block: unreachableBlock, lastReject: UNREACHABLE_MESSAGE },
  ]);
  assert.equal(cut.block?.code, "SERVER_UNREACHABLE");
  const { s } = run([{ type: "loaded", order: paidBy(SIG_A) }], cut);
  assert.equal(s.phase.name, "paid");
  assert.equal(isMinePaid(s), true);
  assert.equal(s.block, null);
});

test("③′ 영수증이 전송 응답보다 먼저 와도(응답이 늦게 끊김): 기존 영수증으로 깜빡이지 않고, 늦은 연결 실패는 무시", () => {
  const { s: early } = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "signed", sig: SIG_A, wallet: ME },
    { type: "loaded", order: paidBy(SIG_A) },
  ]);
  assert.equal(isMinePaid(early), true, "보내기 전에 서명을 기록하므로 처음부터 결제 완료");
  const { s, phases } = run([{ type: "fail", phase: { name: "rejected", text: UNREACHABLE_MESSAGE, retry: true }, block: unreachableBlock, lastReject: UNREACHABLE_MESSAGE }], early);
  assert.deepEqual(phases, ["paid"]);
  assert.equal(s.block, null);
});

test("확인 전에 시작한 거절 확인이 확인 뒤에 연결 실패로 끝나면 무시한다 (상태·팝업 그대로). 닫기는 언제나 된다", () => {
  const paid = run([{ type: "loaded", order: paidBy(SIG_A) }]).s;
  assert.equal(payScreenReducer(paid, { type: "block", block: unreachableBlock }).block, null);
  assert.equal(payScreenReducer(paid, { type: "block", block: unreachableBlock, startedAfterPaid: false }).block, null);
  const pending = run([{ type: "loaded", order: order("pending") }]).s;
  const opened = payScreenReducer(pending, { type: "block", block: unreachableBlock });
  assert.equal(opened.block?.code, "SERVER_UNREACHABLE", "확인 전 시뮬레이션 연결 실패는 공통 연결 팝업");
  assert.equal(payScreenReducer(opened, { type: "block", block: null }).block, null);
});

// 4c 2차 재검수 🔴: 확인 뒤에 새로 시작한 "결제 시도 (거절 확인용)"이 HTML 502를 받으면 연결 팝업을 연다 (ADR-018 #3).
const probe502 = new HttpError(502, SERVER_UNREACHABLE, UNREACHABLE_MESSAGE);
const probeRpc502: TxFailure = { kind: "unreachable", text: UNREACHABLE_MESSAGE, code: null, logLine: null };

for (const [label, receiptOrder, mine] of [
  ["paid-other", paidBy("5someoneElse", "OtherWallet22222"), false],
  ["paid-mine", paidBy(SIG_A), true],
] as const) {
  test(`확인 뒤에 시작한 거절 확인의 연결 실패 (${label}): 팝업이 열리고, 영수증·완료 상태는 그대로, 다음 불러오기 뒤에도 남는다`, () => {
    const from = run([{ type: "loaded", order: order("pending") }, { type: "start" }, { type: "signed", sig: SIG_A, wallet: ME }, { type: "loaded", order: receiptOrder }]).s;
    assert.equal(from.phase.name, "paid");
    assert.equal(isMinePaid(from), mine);
    for (const failure of [probe502, probeRpc502]) {
      const v = probeFailureView(failure);
      assert.equal(v.text, UNREACHABLE_MESSAGE, "결과 칸에는 연결 문구 (HTML 원문이 아니다)");
      assert.equal(v.code ?? null, null);
      const { s, phases } = run(
        [
          { type: "block", block: v.block, startedAfterPaid: true },
          { type: "loaded", order: receiptOrder }, // 다음 불러오기
          { type: "loaded", order: order("pending") }, // 늦은 pending 응답도 영수증을 지우지 않는다
        ],
        from,
      );
      assert.deepEqual(phases, ["paid", "paid", "paid"]);
      assert.equal(s.block?.code, "SERVER_UNREACHABLE", "확인 뒤에 새로 시작한 거절 확인의 연결 실패는 공통 연결 팝업");
      assert.equal(s.blockAfterPaid, true);
      assert.equal(isMinePaid(s), mine, "paid-mine·paid-other 판단은 그대로");
      assert.equal(s.data?.receipt?.tx_signature, receiptOrder.receipt?.tx_signature, "영수증 그대로");
      const closed = payScreenReducer(s, { type: "block", block: null });
      assert.equal(closed.block, null, "닫으면 영수증 화면이 남는다");
      assert.equal(closed.blockAfterPaid, false);
      assert.equal(closed.phase.name, "paid");
      assert.equal(isMinePaid(closed), mine);
    }
  });
}

test("확인 뒤에 시작한 거절 확인이 프로그램 거절이면 결과 칸에 지금처럼 보이고 팝업은 열지 않는다", () => {
  const v = probeFailureView({ kind: "already_paid", text: "이미 결제된 주문입니다", code: null, logLine: "already in use" } satisfies TxFailure);
  assert.deepEqual(v, { text: "프로그램이 거절함: 이미 결제된 주문입니다", code: null, block: null });
  const budget = probeFailureView({ kind: "budget", text: "광고 예산 부족 — 보상 없음", code: 6002, logLine: null } satisfies TxFailure);
  assert.equal(budget.text, "프로그램이 거절함: 광고 예산 부족 — 보상 없음");
  assert.equal(budget.code, 6002);
  assert.equal(budget.block, null);
  const other = probeFailureView(new HttpError(409, "ORDER_ALREADY_PAID", "이미 결제된 주문입니다"));
  assert.deepEqual(other, { text: "이미 결제된 주문입니다", block: null }, "연결 실패가 아닌 서버 오류는 문구만");
});

test("확인 전에 결제 시도가 연 팝업은 지금처럼 이 화면의 영수증이 오면 닫히고, 다음 결제 시도는 확인 뒤 표시를 지운다", () => {
  const pending = run([{ type: "loaded", order: order("pending") }, { type: "signed", sig: SIG_A, wallet: ME }]).s;
  const opened = payScreenReducer(pending, { type: "block", block: unreachableBlock, startedAfterPaid: false });
  assert.equal(opened.blockAfterPaid, false);
  assert.equal(payScreenReducer(opened, { type: "loaded", order: paidBy(SIG_A) }).block, null, "확인 전에 열린 팝업은 자동으로 닫힌다");
  // 확인 전 주문에 startedAfterPaid가 잘못 넘어와도 자동 닫기 대상으로 둔다 (확인 전이면 결제 시도와 같다)
  const stray = payScreenReducer(pending, { type: "block", block: unreachableBlock, startedAfterPaid: true });
  assert.equal(stray.blockAfterPaid, false);
});

test("다른 결제로 끝난 주문: 확인 전에 받은 거절 팝업은 남고(기존 영수증 설명), 확인 뒤 늦은 거절은 이유만 남긴다", () => {
  const { s: before } = run([{ type: "loaded", order: order("pending") }, { type: "start" }, { type: "signed", sig: SIG_B, wallet: ME }, { type: "sendRejected", sig: SIG_B }, rejectedAlreadyPaid]);
  const { s: other } = run([{ type: "loaded", order: paidBy("5someoneElse", "OtherWallet22222") }], before);
  assert.equal(other.phase.name, "paid");
  assert.equal(isMinePaid(other), false);
  assert.equal(other.block?.code, "ORDER_ALREADY_PAID", "이 화면의 거래가 아니면 팝업은 그대로");

  const { s: late, phases } = run([{ type: "loaded", order: paidBy("5someoneElse", "OtherWallet22222") }, rejectedAlreadyPaid]);
  assert.deepEqual(phases, ["paid", "paid"]);
  assert.equal(late.block, null);
  assert.equal(late.lastReject, "이미 결제된 주문입니다", "기존 영수증 문구에 쓸 이유는 남긴다");
});

test("완료는 되돌아가지 않는다: 확인 뒤의 pending·영수증 없는 응답은 앞의 영수증을 유지, 서명이 채워진 새 영수증은 받는다", () => {
  const { s, phases } = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "signed", sig: SIG_A, wallet: ME },
    { type: "loaded", order: paidBy(null) }, // 서명이 아직 빈 영수증 → 같은 지갑·보낸 기록 → 임시로 결제 완료
    { type: "loaded", order: order("pending") }, // 늦은 pending
    { type: "loaded", order: order("paid", null) }, // 영수증 없는 paid
  ]);
  assert.deepEqual(phases.slice(3), ["paid", "paid", "paid"]);
  assert.equal(s.data?.receipt?.tx_signature, null);
  assert.equal(isMinePaid(s), true);
  const filled = payScreenReducer(s, { type: "loaded", order: paidBy(SIG_A) });
  assert.equal(filled.data?.receipt?.tx_signature, SIG_A);
  assert.equal(isMinePaid(filled), true);
  assert.equal(keepConfirmed(null, order("pending")).order.status, "pending");
});

test("서명이 빈 영수증의 임시 판단: 전송이 확실히 거절된 거래는 보낸 기록으로 치지 않는다", () => {
  const { s } = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "signed", sig: SIG_B, wallet: ME },
    { type: "sendRejected", sig: SIG_B },
    { type: "loaded", order: paidBy(null) },
  ]);
  assert.equal(isMinePaid(s), false);
});

test("🟡 다시 결제 버튼: pending이어도 화면이 계산한 남은 시간이 0이면 숨긴다", () => {
  const o = order("pending").order;
  assert.equal(canPayAgain(o, NOW), true);
  assert.equal(canPayAgain(o, NOW + 300), false, "만료 시각");
  assert.equal(canPayAgain(o, NOW + 900), false, "조회가 끊긴 동안 만료가 지남");
  assert.equal(canPayAgain(order("paid").order, NOW), false);
  assert.equal(canPayAgain(null, NOW), false);
});

test("회귀: 확인 전 흐름은 그대로 (만료 → rejected, 예산 부족 → 보상 없이 결제, 지갑 취소는 팝업 없음)", () => {
  assert.equal(run([{ type: "loaded", order: order("expired") }]).s.phase.name, "rejected");
  const budget = { ...order("pending"), reward_preview: { status: "budget_short" } } as unknown as OrderResponse;
  assert.equal(run([{ type: "loaded", order: budget }]).s.phase.name, "no_reward_offer");
  const cancelled = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "fail", phase: { name: "rejected", text: "지갑에서 승인을 취소했습니다", retry: true }, lastReject: "지갑에서 승인하지 않았습니다" },
  ]).s;
  assert.equal(cancelled.phase.name, "rejected");
  assert.equal(cancelled.block, null);
  const sixThousandTwo = run([
    { type: "loaded", order: order("pending") },
    { type: "start" },
    { type: "fail", phase: { name: "no_reward_offer", reason: "광고 예산 부족 — 보상 없음" }, block: txFailureCopy({ kind: "budget", text: "", code: 6002 }) ?? undefined },
  ]).s;
  assert.equal(sixThousandTwo.phase.name, "no_reward_offer");
  assert.equal(sixThousandTwo.block, null);
});
