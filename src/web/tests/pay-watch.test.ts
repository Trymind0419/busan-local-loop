// 가게 QR 패널의 주문 지켜보기 (lib/payWatch.ts, Codex 4f 🔴 수정): paid 고정, 시도 seq, 60초 팝업의 (주문, seq) 묶음.
// 실행: cd src/web && bun run test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyResponse,
  ISSUED_TIMEOUT_SEC,
  markTimeoutShown,
  newWatch,
  statusOf,
  timeoutDue,
  timeoutValid,
  viewOf,
  type OrderWatch,
} from "@/lib/payWatch";
import type { LastAttempt, OrderResponse, Receipt } from "@/lib/types";

const ORDER = "1796633400123000";
const T0 = 1_000_000; // 주문 생성 시각
const EXPIRES = T0 + 300;

function resp(status: "pending" | "paid" | "expired", attempt: Partial<LastAttempt> | null, orderId = ORDER): OrderResponse {
  return {
    order: { order_id: orderId, status, expires_at: EXPIRES } as OrderResponse["order"],
    reward_preview: null,
    receipt: status === "paid" ? ({ order_id: orderId, amount: 2000 } as Receipt) : null,
    last_attempt: attempt
      ? { seq: 1, kind: "issued", code: null, message: "m", details: {}, at: T0, account: "PUP6…Ejfc", ...attempt }
      : null,
  };
}

/** 응답을 차례로 반영하고 (watch, 각 단계 이벤트 수)를 돌려준다. */
function run(steps: [OrderResponse, number][], start: OrderWatch = newWatch(ORDER)) {
  let w = start;
  const counts: number[] = [];
  for (const [r, now] of steps) {
    const { watch, events } = applyResponse(w, r, now);
    w = watch;
    counts.push(events.length);
  }
  return { w, counts };
}

test("(가) paid를 본 뒤 늦게 도착한 pending 응답은 영수증을 되돌리지 않고 60초 팝업도 없다", () => {
  const { w } = run([
    [resp("pending", { seq: 1, kind: "issued" }), T0 + 1], // 발급 관측
    [resp("paid", { seq: 1, kind: "issued" }), T0 + 5], // 뒤 요청의 paid가 먼저 도착
    [resp("pending", { seq: 1, kind: "issued" }), T0 + 70], // 60초가 지난 뒤 앞 요청의 pending이 도착
  ]);
  assert.equal(statusOf(w, T0 + 70), "paid");
  assert.ok(viewOf(w)?.receipt, "영수증 유지");
  assert.equal(viewOf(w)?.order.status, "paid");
  assert.equal(timeoutDue(w, T0 + 70), null);
  assert.equal(timeoutValid(w, 1, T0 + 70), false);
});

test("(나) issued(seq=3)의 60초 팝업 뒤 issued(seq=4)가 오면 이전 팝업은 무효, 타이머는 seq=4부터 다시 잰다", () => {
  let { w } = run([[resp("pending", { seq: 3, kind: "issued" }), T0 + 10]]);
  assert.equal(timeoutDue(w, T0 + 10 + ISSUED_TIMEOUT_SEC - 1), null, "59초에는 아직");
  assert.equal(timeoutDue(w, T0 + 10 + ISSUED_TIMEOUT_SEC), 3, "60초에 seq 3 팝업");
  w = markTimeoutShown(w, 3);
  assert.equal(timeoutDue(w, T0 + 75), null, "같은 시도로 두 번 띄우지 않는다");
  assert.equal(timeoutValid(w, 3, T0 + 75), true, "seq 3 팝업은 아직 맞다");

  const r4 = applyResponse(w, resp("pending", { seq: 4, kind: "issued" }), T0 + 80);
  w = r4.watch;
  assert.equal(r4.events.length, 1, "새 시도 이벤트");
  assert.equal(timeoutValid(w, 3, T0 + 80), false, "seq 3 팝업은 닫혀야 한다");
  assert.equal(timeoutDue(w, T0 + 80 + ISSUED_TIMEOUT_SEC - 1), null, "seq 4는 받은 시각부터 다시 잰다");
  assert.equal(timeoutDue(w, T0 + 80 + ISSUED_TIMEOUT_SEC), 4);
});

test("(나') 늦게 도착한 옛 시도(seq 감소)는 무시한다 — 이벤트도, 타이머 초기화도 없다", () => {
  const { w, counts } = run([
    [resp("pending", { seq: 4, kind: "issued" }), T0 + 10],
    [resp("pending", { seq: 3, kind: "rejected", code: "INSUFFICIENT_TOKEN" }), T0 + 12],
    [resp("pending", { seq: 4, kind: "issued" }), T0 + 13],
  ]);
  assert.deepEqual(counts, [1, 0, 0]);
  assert.equal(w.seq, 4);
  assert.equal(w.issued?.seenAt, T0 + 10);
  assert.equal(timeoutDue(w, T0 + 10 + ISSUED_TIMEOUT_SEC), 4);
});

test("(다) 60초 경계: 만료가 먼저면 팝업 없음, 열린 팝업도 만료 뒤 무효", () => {
  // 주문 만료(EXPIRES)가 발급 + 60초보다 먼저 온다
  const seen = EXPIRES - 30;
  const { w } = run([[resp("pending", { seq: 1, kind: "issued" }), seen]]);
  assert.equal(timeoutDue(w, seen + ISSUED_TIMEOUT_SEC), null, "만료된 주문에는 60초 팝업을 띄우지 않는다");
  // 60초 팝업이 떠 있는 중에 만료 시각을 넘기면 무효
  const { w: w2 } = run([[resp("pending", { seq: 1, kind: "issued" }), T0]]);
  assert.equal(timeoutDue(w2, T0 + 60), 1);
  assert.equal(timeoutValid(w2, 1, EXPIRES), true, "만료 시각 그 초까지는 유효");
  assert.equal(timeoutValid(w2, 1, EXPIRES + 1), false, "만료 뒤에는 닫는다");
  // 서버가 expired로 계산해 준 응답도 같다
  const { w: w3 } = run([[resp("pending", { seq: 1, kind: "issued" }), T0], [resp("expired", { seq: 1, kind: "issued" }), T0 + 61]]);
  assert.equal(timeoutDue(w3, T0 + 61), null);
});

test("(다) 60초 경계: 결제 완료가 같은 순간 도착하면 팝업 없음, 열린 팝업은 무효", () => {
  const { w } = run([
    [resp("pending", { seq: 1, kind: "issued" }), T0],
    [resp("paid", { seq: 1, kind: "issued" }), T0 + ISSUED_TIMEOUT_SEC],
  ]);
  assert.equal(timeoutDue(w, T0 + ISSUED_TIMEOUT_SEC), null);
  assert.equal(timeoutValid(w, 1, T0 + ISSUED_TIMEOUT_SEC), false);
});

test("(다) 60초 경계: 59초에 새 시도(거절)가 오면 이전 발급의 팝업은 영영 뜨지 않는다", () => {
  const { w } = run([
    [resp("pending", { seq: 1, kind: "issued" }), T0],
    [resp("pending", { seq: 2, kind: "rejected", code: "INSUFFICIENT_SOL" }), T0 + 59],
  ]);
  assert.equal(w.issued, null);
  for (const t of [T0 + 60, T0 + 120, T0 + 200]) assert.equal(timeoutDue(w, t), null);
  assert.equal(timeoutValid(w, 1, T0 + 60), false);
});

test("링크 없는 paid → 링크 있는 paid → 늦은 pending: 거래 링크·금고 잔액이 생기고 유지된다", () => {
  const paidWith = (receipt: Partial<Receipt>): OrderResponse => {
    const r = resp("paid", { seq: 1, kind: "issued" });
    return { ...r, receipt: { ...r.receipt!, ...receipt } };
  };
  const sig = "5sig";
  const early = paidWith({ tx_signature: null, explorer_url: null, vault_balance_after: null });
  const full = paidWith({ tx_signature: sig, explorer_url: `https://explorer/tx/${sig}`, vault_balance_after: 49_600 });
  let { w } = run([
    [resp("pending", { seq: 1, kind: "issued" }), T0],
    [early, T0 + 3],
  ]);
  assert.equal(viewOf(w)?.receipt?.explorer_url, null, "처음에는 거래 확인 중");
  ({ w } = run([[full, T0 + 5]], w));
  assert.equal(viewOf(w)?.receipt?.explorer_url, `https://explorer/tx/${sig}`, "다음 paid에서 링크가 생긴다");
  assert.equal(viewOf(w)?.receipt?.tx_signature, sig);
  assert.equal(viewOf(w)?.receipt?.vault_balance_after, 49_600);
  ({ w } = run([[resp("pending", { seq: 1, kind: "issued" }), T0 + 70]], w));
  assert.equal(statusOf(w, T0 + 70), "paid", "늦은 pending으로 되돌아가지 않는다");
  assert.equal(viewOf(w)?.receipt?.explorer_url, `https://explorer/tx/${sig}`, "링크 유지");
  assert.equal(viewOf(w)?.receipt?.vault_balance_after, 49_600, "금고 잔액 유지");
  // 순서가 뒤바뀌어 링크 없는 paid가 늦게 와도 이미 채워진 값을 null로 덮어쓰지 않는다
  ({ w } = run([[early, T0 + 72]], w));
  assert.equal(viewOf(w)?.receipt?.explorer_url, `https://explorer/tx/${sig}`, "null로 덮어쓰지 않는다");
  assert.equal(viewOf(w)?.receipt?.vault_balance_after, 49_600);
  assert.equal(timeoutDue(w, T0 + 72), null);
});

test("다른 주문의 응답은 무시하고, 응답 전에는 상태가 없다", () => {
  const w0 = newWatch(ORDER);
  assert.equal(statusOf(w0, T0), null);
  const { watch, events } = applyResponse(w0, resp("paid", { seq: 9 }, "999"), T0);
  assert.equal(watch, w0);
  assert.equal(events.length, 0);
});
