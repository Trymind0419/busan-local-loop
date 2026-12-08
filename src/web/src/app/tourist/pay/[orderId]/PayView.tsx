"use client";
// 관광객 결제 확인·승인 (/tourist/pay/[orderId]) — 웹 결제 QR 폴백 계약 (solana_pay §6).
// 같은 POST /api/pay/{id}로 거래를 받아 지갑에 서명만 받고(signTransaction), 화면이 preflight를 켜고 보낸다.
// 그래서 프로그램 오류(6001·6002·already in use)를 직접 받아 "보상 없음" 재승인으로 바꿀 수 있다.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Transaction } from "@solana/web3.js";
import { TopBar } from "@/components/TopBar";
import { DemoTools, WalletBar } from "@/components/WalletBar";
import { shopThumb } from "@/components/art";
import { useAppConfig, useSigner } from "@/components/Providers";
import { SplitReceiptCard } from "@/components/SplitReceiptCard";
import { PayBlockDialog } from "@/components/PayBlockDialog";
import { payBlockCopy, txFailureCopy, type BlockCopy } from "@/lib/payBlock";
import type { Course, OrderResponse } from "@/lib/types";
import { api, b64ToBytes, HttpError, num, short, won } from "@/lib/client/util";
import { useNow } from "@/lib/client/hooks";
import { checkSignature, describeFailure, isTxFailure, sendSigned, simulateUnsigned, txSignature, type TxFailure } from "@/lib/client/chain";
import { addSent, isMyReceipt, type SentTx } from "@/lib/client/payOutcome";

type Phase =
  | { name: "loading" }
  | { name: "ready" }
  | { name: "signing"; note?: string; detail?: string }
  | { name: "submitted"; sig: string }
  | { name: "unconfirmed"; sig: string } // 확인 제한 시간이 지났다 — 실패가 아니라 결과를 아직 모른다 (4c 검수 🔴1)
  | { name: "paid" }
  | { name: "no_reward_offer"; reason: string }
  | { name: "rejected"; text: string; retry: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 팝업을 닫을 때 원래 버튼이 사라졌으면(결제 버튼 → 서명 상태) 재시도·결제 버튼, 없으면 가게 이름 제목으로 포커스. */
function payFallbackFocus(): HTMLElement | null {
  for (const id of ["pay-retry-btn", "pay-btn", "pay-no-reward-btn", "pay-attempt-btn"]) {
    const el = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    if (el && !el.disabled) return el;
  }
  return document.querySelector<HTMLElement>('[data-testid="pay-merchant"]');
}

export function PayView({ orderId }: { orderId: string }) {
  const { config } = useAppConfig();
  const { signer, demoKey, setDemoKey, demoChoices } = useSigner("tourist");
  const wallet = signer?.address ?? null;
  const [data, setData] = useState<OrderResponse | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [lastSig, setLastSig] = useState<string | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [courseBusy, setCourseBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [block, setBlock] = useState<BlockCopy | null>(null); // 결제 막힘 팝업 (ADR-016)
  // 이 화면에서 마지막으로 누른 결제가 막힌 이유. 주문이 이미 (다른 결제로) 끝났을 때 기존 영수증과 구분해 보여 준다 (4b 후속 ④).
  const [lastReject, setLastReject] = useState<string | null>(null);
  // 이 화면이 보낸(또는 전송 응답이 끊겨 보냈는지 모르는) 거래. 영수증이 이 서명이면 "결제 완료"다 (payOutcome.ts).
  const [sent, setSent] = useState<readonly SentTx[]>([]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const paying = useRef(false);
  const issuedSeq = useRef(0);
  const appliedSeq = useRef(0);
  const now = useNow();

  const load = useCallback(async () => {
    // 폴링 응답이 순서가 뒤바뀌어 와도 옛 응답으로 화면을 되돌리지 않는다.
    const my = ++issuedSeq.current;
    try {
      const r = await api<OrderResponse>(`/api/orders/${orderId}${wallet ? `?wallet=${wallet}` : ""}`);
      if (my > appliedSeq.current) {
        appliedSeq.current = my;
        setData(r);
        setLoadErr(null);
      }
      return r;
    } catch (e) {
      if (my > appliedSeq.current) setLoadErr((e as Error).message);
      return null;
    }
  }, [orderId, wallet]);

  // 처음 열었을 때·지갑이 바뀔 때·1.5초마다 (Solana Pay QR로 다른 데서 결제돼도 여기서 확인된다)
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 1500);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    api<{ courses: Course[] }>("/api/courses")
      .then((r) => setCourse(r.courses[0] ?? null))
      .catch(() => setCourse(null));
  }, []);

  // 조회 결과로 화면 상태를 정한다 (진행 중인 서명·전송은 건드리지 않는다).
  useEffect(() => {
    if (!data) return;
    const p = phaseRef.current.name;
    if (data.order.status === "paid" && data.receipt) {
      setPhase({ name: "paid" });
      return;
    }
    if (p === "signing" || p === "submitted" || p === "paid") return;
    if (data.order.status === "expired") {
      setPhase({ name: "rejected", text: "주문이 만료되었습니다. 가게에서 새 주문을 만들어 주세요", retry: false });
      return;
    }
    if (p === "rejected" || p === "unconfirmed") return;
    if (p === "no_reward_offer") {
      // 무보상 제안 중에 예산이 회복되었거나 코스 밖이 되면 제안을 거두고 바뀐 조건으로 다시 승인받는다 (ADR-015 #4).
      const st = data.reward_preview?.status;
      if (st === "reward" || st === "off_course") {
        setPhase({ name: "ready" });
        setNotice(
          st === "reward"
            ? "광고 예산이 다시 충분해져 보상 결제로 바뀌었습니다. 아래 내용을 확인하고 결제해 주세요"
            : "코스 밖 결제로 바뀌었습니다. 아래 내용을 확인하고 결제해 주세요",
        );
      }
      return;
    }
    if (data.reward_preview?.status === "budget_short") {
      setPhase({ name: "no_reward_offer", reason: "광고 예산 부족 — 보상 없음" });
      return;
    }
    if (p === "loading") setPhase({ name: "ready" });
  }, [data]);

  async function selectCourse(courseId: string | null) {
    if (!wallet) return;
    setCourseBusy(true);
    try {
      await api("/api/tourist/course", { method: "PUT", json: { wallet, course_id: courseId } });
      setNotice(null);
      if (phaseRef.current.name === "no_reward_offer" || phaseRef.current.name === "rejected") setPhase({ name: "ready" });
      await load();
    } finally {
      setCourseBusy(false);
    }
  }

  function failTo(f: TxFailure) {
    const c = txFailureCopy(f); // 결제를 막는 거절은 팝업으로도 (예산 부족·취소는 아님, ADR-016 #6)
    if (c) setBlock(c);
    if (f.kind !== "budget") setLastReject(f.text);
    if (f.kind === "budget") setPhase({ name: "no_reward_offer", reason: "광고 예산 부족 — 보상 없음" });
    else if (f.kind === "already_paid" || f.kind === "expired") setPhase({ name: "rejected", text: f.text, retry: false });
    else setPhase({ name: "rejected", text: f.code ? `${f.text} (오류 ${f.code})` : f.text, retry: true });
  }

  /** 결제 버튼. 두 번 눌러도 요청은 하나만 나간다. */
  async function pay(rewardZero: boolean) {
    if (paying.current) return;
    paying.current = true;
    try {
      await payAttempt(rewardZero, 0);
    } finally {
      paying.current = false;
    }
  }

  /**
   * 결제: POST → (화면이 승인받은 보상 조건과 비교) → 서명만 → preflight 켜고 전송 → 온체인 확인 (최대 60초).
   * blockhash가 지나면 한 번 새 거래로 다시 묻는다.
   */
  async function payAttempt(rewardZero: boolean, attempt: number) {
    if (!signer || !data) return;
    // 이 버튼을 누를 때 화면이 보여 준 조건 (ADR-015 #4). "보상 없이 결제"는 코스 안·보상 없음이다.
    const shown = data.reward_preview;
    const approvedOnCourse = rewardZero ? true : shown?.status !== "off_course";
    const approvedReward = rewardZero ? false : shown?.status === "reward";
    setNotice(null);
    setBlock(null);
    setLastReject(null);
    setPhase({ name: "signing", note: attempt ?"승인 시간이 지나 새 거래로 다시 묻습니다" : undefined });
    setProbeState(null);
    let orderRecord: string | undefined;
    try {
      const r = await api<{ transaction: string; message: string; order_record: string; on_course: boolean; expect_reward: boolean }>(
        `/api/pay/${orderId}${rewardZero ? "?reward=0" : ""}`,
        { method: "POST", json: { account: signer.address } },
      );
      // 서버가 조립한 보상 조건이 화면에서 승인받은 것과 다르면 서명하지 않고 바뀐 내용을 보여 다시 승인받는다.
      if (r.on_course !== approvedOnCourse || r.expect_reward !== approvedReward) {
        setPhase({ name: "ready" });
        setNotice(`결제 조건이 바뀌었습니다 — ${r.message}. 바뀐 내용을 확인하고 다시 눌러 주세요`);
        await load();
        return;
      }
      setPhase({ name: "signing", note: attempt ? "승인 시간이 지나 새 거래로 다시 묻습니다" : undefined, detail: r.message });
      orderRecord = r.order_record;
      const tx = Transaction.from(b64ToBytes(r.transaction));
      let signed: Transaction;
      try {
        signed = await signer.sign(tx);
      } catch (e) {
        if (e instanceof HttpError) {
          // 데모 서명 API(/api/demo/sign)의 오류. 연결 끊김(SERVER_UNREACHABLE)은 POST /api/pay와 같은 연결 팝업으로 보인다.
          setBlock(payBlockCopy(e.code, e.details, "tourist", e.message));
          setLastReject(e.message);
          setPhase({ name: "rejected", text: e.message, retry: true });
          return;
        }
        const msg = (e as Error).message ?? String(e);
        setLastReject(msg === "WALLET_CHANGED" ? "지갑이 거래를 바꿔 보내지 않았습니다" : "지갑에서 승인하지 않았습니다");
        if (msg === "WALLET_CHANGED") {
          setBlock(txFailureCopy({ kind: "wallet_changed", text: "지갑이 거래를 바꿨습니다 — 보내지 않았습니다", code: null }));
          setPhase({ name: "rejected", text: "지갑이 거래를 바꿨습니다 — 보내지 않았습니다", retry: true });
        } else {
          setPhase({ name: "rejected", text: describeFailure([], msg).kind === "user_rejected" ? "지갑에서 승인을 취소했습니다" : `서명 실패: ${msg}`, retry: true });
        }
        return;
      }
      const from = signer.address;
      const localSig = txSignature(signed);
      let sig: string;
      try {
        sig = await sendSigned(signed, orderRecord);
      } catch (e) {
        // 전송 응답이 끊기면 거래가 체인에 닿았는지 모른다. 서명을 기록해 두어, 뒤늦게 이 서명의 영수증이 오면 성공으로 본다.
        if (localSig && isTxFailure(e) && e.kind === "unreachable") setSent((s) => addSent(s, localSig, from));
        throw e;
      }
      setSent((s) => addSent(s, sig, from));
      setLastSig(sig);
      setPhase({ name: "submitted", sig });
      const until = Date.now() + 60_000;
      while (Date.now() < until) {
        await sleep(1500);
        const o = await load();
        if (o?.order.status === "paid" && o.receipt) {
          setPhase({ name: "paid" });
          return;
        }
        const st = await checkSignature(sig, orderRecord).catch(() => null);
        if (st && st !== "ok") {
          failTo(st);
          return;
        }
      }
      // 제한 시간 안에 확정 소식이 없다: 실패로 단정하지 않는다. 주문 조회는 계속 돌고, 이 서명의 영수증이 오면 결제 완료로 바뀐다.
      setPhase({ name: "unconfirmed", sig });
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.code !== "REWARD_UNAVAILABLE") {
          setBlock(payBlockCopy(e.code, e.details, "tourist", e.message));
          setLastReject(e.message);
        }
        if (e.code === "REWARD_UNAVAILABLE") setPhase({ name: "no_reward_offer", reason: "광고 예산 부족 — 보상 없음" });
        else if (e.code === "ORDER_EXPIRED" || e.code === "ORDER_ALREADY_PAID") setPhase({ name: "rejected", text: e.message, retry: false });
        else setPhase({ name: "rejected", text: e.message, retry: true });
        return;
      }
      if (isTxFailure(e)) {
        if (e.kind === "blockhash" && attempt === 0 && data.order.status === "pending") return payAttempt(rewardZero, 1);
        failTo(e);
        return;
      }
      setBlock(payBlockCopy("CLIENT_ERROR", {}, "tourist", (e as Error).message));
      setLastReject((e as Error).message);
      setPhase({ name: "rejected", text: (e as Error).message, retry: true });
    }
  }

  /**
   * "결제 시도 (거절 확인용)" — DEMO_SKIP_PRECHECK=true일 때만. 서버 사전 검사 없이 받은 거래를 **시뮬레이션만** 해서
   * 프로그램의 거절(already in use · 6001 · 6002)을 그대로 보인다 (시연 3, 별도 검증 1). 서명·전송은 하지 않는다.
   * 프로그램이 받아들이면(예: 그사이 예산 회복) 결제하지 않고, 바뀐 조건을 알린 뒤 정상 결제 버튼에서 따로 승인받게 한다 (ADR-015 #4).
   */
  const [probeState, setProbeState] = useState<{ busy: boolean; text?: string; code?: number | null; ok?: boolean } | null>(null);
  async function probe() {
    if (!signer || probeState?.busy) return;
    setProbeState({ busy: true });
    try {
      const r = await api<{ transaction: string; order_record: string; message: string }>(`/api/pay/${orderId}`, {
        method: "POST",
        json: { account: signer.address },
      });
      const sim = await simulateUnsigned(r.transaction, r.order_record);
      if (sim === "ok") {
        const text = `프로그램이 이 거래를 거절하지 않습니다 — 조건이 바뀌었습니다 (${r.message}). 보내지 않았습니다. 결제하려면 결제 버튼에서 바뀐 내용을 확인하고 승인해 주세요`;
        const p = phaseRef.current.name;
        if (data?.order.status === "pending" && (p === "no_reward_offer" || p === "rejected")) {
          // 정상 결제 버튼(보상 조건 비교를 거치는 경로)으로 돌려보낸다. 이 버튼 영역은 사라지므로 안내는 공용 배너로.
          setProbeState(null);
          setPhase({ name: "ready" });
          setNotice(text);
        } else {
          setProbeState({ busy: false, ok: true, text });
        }
        await load();
        return;
      }
      setProbeState({ busy: false, text: `프로그램이 거절함: ${sim.text}`, code: sim.code });
    } catch (e) {
      if (isTxFailure(e) && e.kind === "unreachable") setProbeState({ busy: false, text: e.text }); // 연결 실패는 프로그램 거절이 아니다
      else if (isTxFailure(e)) setProbeState({ busy: false, text: `프로그램이 거절함: ${e.text}`, code: e.code });
      else setProbeState({ busy: false, text: (e as Error).message });
    }
  }

  const o = data?.order;
  const rp = data?.reward_preview;
  const remain = o ? Math.max(0, o.expires_at - now) : 0;
  const skip = Boolean(config?.demo_skip_precheck);
  const busy = phase.name === "signing" || phase.name === "submitted";
  const selectedCourse = rp?.course_id ?? null;
  const receipt = data?.receipt ?? null;
  // 완료 표시는 이 화면이 보낸 거래가 그 영수증일 때만 "결제 완료". 서명이 같으면 시간 초과·뒤이은 거절보다 성공이 우선이고,
  // 이 화면에서 보낸 적이 없으면(다시 연 주문) 같은 지갑이어도 기존 영수증으로 구분한다 (payOutcome.ts).
  const mine = isMyReceipt(receipt, sent);

  return (
    <>
      <TopBar active="tourist" />
      <main className="page narrow">
        {loadErr && !data && <div className="banner bad">{loadErr}</div>}
        {o && (
          <section className="pay" data-testid="pay-card">
            <div className="pay-merchant">
              <span className="thumb is-sm" style={shopThumb(o.merchant_id)} aria-hidden="true" />
              <div>
                <span className="eyebrow">결제할 가게</span>
                <h1 data-testid="pay-merchant" tabIndex={-1}>
                  {o.merchant_name}
                </h1>
              </div>
              <span className="pay-order">주문 {o.order_id.slice(-6)}</span>
            </div>

            <div className="pay-ttl">
              <div className="pay-amount" data-testid="pay-amount">
                {num(o.amount)}
                <small>원</small>
              </div>
              {o.status === "pending" && remain > 0 && (
                <>
                  <div className={`ttl ${remain <= 30 ? "is-low" : ""}`} style={{ marginTop: 16 }}>
                    <i style={{ transform: `scaleX(${Math.min(1, remain / Math.max(1, o.ttl_seconds))})` }} />
                  </div>
                  <span className="timer">
                    {Math.floor(remain / 60)}:{String(remain % 60).padStart(2, "0")} 남음
                  </span>
                </>
              )}
            </div>

            {wallet && rp && phase.name !== "paid" && (
              <div className="stack">
                {rp.status === "reward" && (
                  <div data-testid="reward-preview">
                    <dl className="eff">
                      <div>
                        <dt>가게가 받는 돈</dt>
                        <dd>{won(o.amount)} 전액</dd>
                      </div>
                      <div>
                        <dt>광고비에서 나뉘는 돈</dt>
                        <dd>{won(rp.ad_fee)}</dd>
                      </div>
                      <div>
                        <dt>내 포인트 (예상)</dt>
                        <dd className="is-t">+{num(rp.point_share)}P</dd>
                      </div>
                    </dl>
                    <p className="eff-note">결제액의 2%가 가게 금고의 광고비에서 포인트로 나뉩니다. 확정 값은 온체인 기록을 따릅니다.</p>
                  </div>
                )}
                {rp.status === "off_course" && (
                  <div className="banner info" data-testid="reward-preview">
                    코스 밖 결제라 보상이 없어요
                    <span className="small">가게는 결제액 전액을 받고, 광고비는 0원입니다.</span>
                  </div>
                )}
                {rp.status === "budget_short" && phase.name !== "no_reward_offer" && (
                  <div className="banner warn" data-testid="reward-preview">
                    광고 예산 부족 — 보상 없음
                  </div>
                )}
                <div className="pay-course">
                  <span>{rp.course_title ? `${rp.course_title}로 결제` : "코스를 고르지 않았어요"}</span>
                  {course && (
                    <button
                      className="link"
                      disabled={courseBusy || busy}
                      onClick={() => selectCourse(selectedCourse ? null : course.id)}
                      data-testid="pay-course-toggle"
                    >
                      {selectedCourse ? "코스 해제" : `${course.title} 고르기`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {phase.name !== "paid" && (
              <div className="pay-wallet">
                <WalletBar signer={signer} demoKey={demoKey} hint="결제할 지갑을 연결하세요" />
              </div>
            )}

            {/* 상태별 동작 */}
            {phase.name === "loading" && (
              <p className="fine">
                <span className="spin" /> 불러오는 중
              </p>
            )}

            {notice && (phase.name === "ready" || phase.name === "no_reward_offer") && (
              <div className="banner warn" data-testid="pay-notice">
                {notice}
              </div>
            )}

            {phase.name === "ready" && (
              <button className="btn block" disabled={!signer} onClick={() => pay(false)} data-testid="pay-btn">
                {signer ? `${won(o.amount)} 결제` : "지갑을 연결하세요"}
              </button>
            )}

            {phase.name === "signing" && (
              <div className="state" role="status">
                <span className="spin" />
                <b>지갑에서 승인해 주세요</b>
                <p>약 30초 안에 승인하면 됩니다{phase.note ? `. ${phase.note}` : ""}</p>
                {phase.detail && (
                  <p className="small" data-testid="pay-detail">
                    승인할 내용: {phase.detail}
                  </p>
                )}
              </div>
            )}

            {phase.name === "submitted" && (
              <div className="state" role="status" data-testid="submitted">
                <span className="spin" />
                <b>솔라나에서 확인 중</b>
                <p>확인되기 전에는 성공으로 표시하지 않아요. 거래 {short(phase.sig)}</p>
                <span className="state-bar" aria-hidden="true" />
              </div>
            )}

            {phase.name === "unconfirmed" && (
              <div className="stack" data-testid="unconfirmed">
                <div className="banner warn">
                  아직 확정 소식이 없어요
                  <span className="small">
                    거래 {short(phase.sig)}를 보냈지만 60초 안에 확인되지 않았습니다. 실패로 보지 않고 계속 확인합니다. 확정되면 이 화면이 영수증으로 바뀝니다.
                  </span>
                </div>
                {o.status === "pending" && (
                  <button className="btn block ghost" disabled={!signer} onClick={() => pay(false)} data-testid="pay-retry-btn">
                    다시 시도
                  </button>
                )}
              </div>
            )}

            {phase.name === "no_reward_offer" && (
              <div className="stack" data-testid="no-reward-offer">
                <div className="banner warn">
                  {phase.reason}
                  <span className="small">
                    가게 광고 예산이 이번 광고비({won(rp?.ad_fee ?? null)})보다 적어요. 보상 없이 결제하면 가게는 전액을 받습니다.
                  </span>
                </div>
                <button className="btn block warn" disabled={!signer} onClick={() => pay(true)} data-testid="pay-no-reward-btn">
                  보상 없이 결제
                </button>
              </div>
            )}

            {phase.name === "rejected" && (
              <div className="stack" data-testid="rejected">
                <div className="banner bad">{phase.text}</div>
                {phase.retry && o.status === "pending" && (
                  <button className="btn block ghost" disabled={!signer} onClick={() => pay(false)} data-testid="pay-retry-btn">
                    다시 시도
                  </button>
                )}
              </div>
            )}

            {phase.name === "paid" && receipt && (
              <div className="stack" data-testid="paid">
                {mine ? (
                  <div className="done" role="status" data-testid="paid-mine">
                    <span className="done-mark" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.2 4.2L19 7" />
                      </svg>
                    </span>
                    <b>결제 완료</b>
                    <span>온체인 주문 기록으로 확인했어요</span>
                  </div>
                ) : (
                  <div className="done is-other" role="status" data-testid="paid-other">
                    <span className="done-mark" aria-hidden="true">
                      i
                    </span>
                    <b>이미 결제가 끝난 주문이에요</b>
                    <span>{lastReject ? `이번 결제는 반영되지 않았어요 (${lastReject}).` : "이 화면에서 보낸 결제가 아니에요."} 아래는 이 주문의 기존 영수증입니다.</span>
                  </div>
                )}
                <SplitReceiptCard receipt={receipt} viewer="tourist" />
                <Link className="btn block quiet" href="/tourist">
                  내 포인트 보기
                </Link>
              </div>
            )}

            {skip && signer && (phase.name === "rejected" || phase.name === "no_reward_offer" || phase.name === "paid") && (
              <div className="verify">
                <div className="verify-head">
                  <div>
                    <b>거절 확인</b>
                    <span>서버 검사 없이 같은 거래를 프로그램에 시뮬레이션만 합니다. 보내지 않습니다.</span>
                  </div>
                  <button className="btn small bad" onClick={probe} disabled={probeState?.busy} data-testid="pay-attempt-btn">
                    {probeState?.busy ? <span className="spin" /> : null} 결제 시도 (거절 확인용)
                  </button>
                </div>
                {probeState?.text && (
                  <div className={`banner ${probeState.ok ? "warn" : "bad"}`} data-testid="probe-result">
                    {probeState.text}
                    {probeState.code ? <span className="small">오류 번호 {probeState.code}</span> : null}
                  </div>
                )}
              </div>
            )}
            {lastSig && phase.name !== "paid" && config && (
              <a className="small" href={config.explorer.tx.replace("{sig}", lastSig)} target="_blank" rel="noreferrer">
                보낸 거래를 탐색기에서 보기
              </a>
            )}

          </section>
        )}
        <DemoTools demoKey={demoKey} setDemoKey={setDemoKey} demoChoices={demoChoices} />
        <PayBlockDialog copy={block} onClose={() => setBlock(null)} fallbackFocus={payFallbackFocus} />
      </main>
    </>
  );
}
