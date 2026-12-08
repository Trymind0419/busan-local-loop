"use client";
// 가게 화면 (/merchant?m=merchant-a) — features §4.1: 금고 예치·인출(플랫폼 키 거절 포함), 주문 QR(300초/3초),
// 실시간 결제 결과(스플릿 영수증), 성과 리포트(온체인 신규/재방문).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Transaction } from "@solana/web3.js";
import { TopBar } from "@/components/TopBar";
import { DemoTools, WalletBar } from "@/components/WalletBar";
import { shortTime } from "@/components/art";
import { useAppConfig, useSigner, type Signer } from "@/components/Providers";
import { QrCode } from "@/components/QrCode";
import { SplitReceiptCard } from "@/components/SplitReceiptCard";
import { PayBlockDialog, type PayBlockAction } from "@/components/PayBlockDialog";
import { attemptCopy, insecureQrCopy, issuedTimeoutCopy, type BlockCopy } from "@/lib/payBlock";
import { applyResponse, markTimeoutShown, newWatch, statusOf, timeoutDue, timeoutValid, viewOf, type OrderWatch } from "@/lib/payWatch";
import type { Dashboard, MerchantListItem, OrderResponse, OrderView } from "@/lib/types";
import { api, b64ToBytes, num, short, won } from "@/lib/client/util";
import { usePolling, useNow } from "@/lib/client/hooks";
import { isTxFailure, sendSigned, waitConfirmed, type TxFailure } from "@/lib/client/chain";

type TxState = { kind: "busy" | "ok" | "err"; text: string; sig?: string } | null;

function explorerTx(tpl: string | undefined, sig: string) {
  return (tpl ?? "https://explorer.solana.com/tx/{sig}?cluster=devnet").replace("{sig}", sig);
}

export function MerchantView({ merchantId }: { merchantId: string }) {
  const router = useRouter();
  const { config } = useAppConfig();
  const { signer, demoKey, setDemoKey, demoChoices } = useSigner("merchant");
  const merchants = usePolling<{ merchants: MerchantListItem[] }>("/api/merchants", 5000);
  const dash = usePolling<Dashboard>(`/api/merchants/${merchantId}/dashboard`, 4000);
  const current = merchants.data?.merchants.find((m) => m.id === merchantId);

  // 데모 서명을 쓰는 중이면 가게 탭을 바꿀 때 그 가게의 데모 키로 따라 바꾼다.
  useEffect(() => {
    if (!current || !demoKey) return;
    const match = demoChoices.find((d) => d.wallet === current.wallet);
    if (match && match.key !== demoKey) setDemoKey(match.key);
  }, [current, demoKey, demoChoices, setDemoKey]);

  const mismatch = signer && current && signer.address !== current.wallet;

  return (
    <>
      <TopBar active="merchant" />
      <main className="page">
        <div className="m-head">
          <div>
            <span className="eyebrow">가게 화면</span>
            <div className="shop-tabs" role="tablist" aria-label="가게 고르기">
              {(merchants.data?.merchants ?? []).map((m) => (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={m.id === merchantId}
                  className={m.id === merchantId ? "on" : ""}
                  onClick={() => router.replace(`/merchant?m=${m.id}`)}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <WalletBar signer={signer} demoKey={demoKey} hint="예치와 인출은 가게 지갑이 직접 서명합니다" />
        </div>
        {mismatch && current && (
          <div className="banner warn" style={{ marginBottom: 16 }}>
            {current.name} 지갑({current.wallet.slice(0, 4)}…)으로 바꿔 주세요. 지금 서명 지갑은 {short(signer!.address)}입니다.
          </div>
        )}

        <div className="m-grid">
          <OrderPanel merchantId={merchantId} hasVault={Boolean(dash.data?.vault)} onPaid={() => void dash.reload()} />
          <VaultPanel
            merchantId={merchantId}
            dash={dash.data}
            signer={mismatch ? null : signer}
            reload={() => {
              void dash.reload();
              void merchants.reload();
            }}
            explorerTpl={config?.explorer.tx}
          />
        </div>

        <ReportPanel dash={dash.data} error={dash.error} />
        <DemoTools demoKey={demoKey} setDemoKey={setDemoKey} demoChoices={demoChoices} />
      </main>
    </>
  );
}

// ───────────── 금고 ─────────────

function VaultPanel(props: {
  merchantId: string;
  dash: Dashboard | null;
  signer: Signer | null;
  reload: () => void;
  explorerTpl?: string;
}) {
  const { merchantId, dash, signer, reload, explorerTpl } = props;
  const { config } = useAppConfig();
  const vault = dash?.vault ?? null;
  const [depositAmt, setDepositAmt] = useState<number | null>(null);
  const [withdrawAmt, setWithdrawAmt] = useState<number | null>(null);
  const [tx, setTx] = useState<TxState>(null);
  const [attempt, setAttempt] = useState<{
    rejected: boolean;
    /** 6006 Unauthorized이고 전후 금고 잔액이 같을 때만 true (시연 5 통과) */
    verified: boolean;
    program_error: { code: number; name: string } | null;
    log_line: string | null;
    vault_balance_before: number;
    vault_balance_after: number;
    attempted_amount: number;
  } | null>(null);
  const [attemptBusy, setAttemptBusy] = useState(false);
  const [platform, setPlatform] = useState<{ cumulative_share: number } | null>(null);

  useEffect(() => {
    setDepositAmt(null);
    setWithdrawAmt(null);
    setTx(null);
    setAttempt(null);
  }, [merchantId]);

  const loadPlatform = () =>
    api<{ cumulative_share: number }>("/api/demo/platform-summary")
      .then(setPlatform)
      .catch(() => setPlatform(null));
  useEffect(() => {
    if (config?.demo_mode) void loadPlatform();
  }, [config?.demo_mode, merchantId, vault?.balance]);

  const dep = depositAmt ?? (vault ? 3000 : 100000);
  const wd = withdrawAmt ?? vault?.balance ?? 0;
  const busy = tx?.kind === "busy";

  async function run(action: "deposit" | "withdraw", amount: number) {
    if (!signer) return;
    setTx({ kind: "busy", text: action === "deposit" ? "예치 거래 서명 대기…" : "인출 거래 서명 대기…" });
    try {
      const r = await api<{ transaction: string }>(`/api/merchants/${merchantId}/tx`, {
        method: "POST",
        json: { action, amount, wallet: signer.address },
      });
      const unsigned = Transaction.from(b64ToBytes(r.transaction));
      let signed: Transaction;
      try {
        signed = await signer.sign(unsigned);
      } catch (e) {
        const msg = (e as Error).message;
        throw { kind: "user_rejected", text: msg === "WALLET_CHANGED" ? "지갑이 거래를 바꿨습니다" : `서명 실패: ${msg}`, code: null, logLine: null } satisfies TxFailure;
      }
      setTx({ kind: "busy", text: "온체인 확인 중…" });
      const sig = await sendSigned(signed);
      const conf = await waitConfirmed(sig);
      if (conf === "ok") {
        setTx({ kind: "ok", text: action === "deposit" ? `${won(amount)} 예치 완료` : `${won(amount)} 인출 완료`, sig });
        setDepositAmt(null);
        setWithdrawAmt(null);
      } else if (conf === "timeout") {
        setTx({ kind: "err", text: "거래가 확정되지 않았습니다. 다시 시도해 주세요", sig });
      } else {
        setTx({ kind: "err", text: conf.text, sig });
      }
    } catch (e) {
      setTx({ kind: "err", text: isTxFailure(e) ? e.text : (e as Error).message });
    } finally {
      reload();
      if (config?.demo_mode) void loadPlatform();
    }
  }

  async function platformAttempt() {
    setAttemptBusy(true);
    setAttempt(null);
    try {
      const r = await api<NonNullable<typeof attempt>>("/api/demo/platform-withdraw", {
        method: "POST",
        json: { merchant_id: merchantId, amount: vault?.balance || undefined },
      });
      setAttempt(r);
    } catch (e) {
      setTx({ kind: "err", text: (e as Error).message });
    } finally {
      setAttemptBusy(false);
      reload();
      void loadPlatform();
    }
  }

  const minRec = vault?.min_recommend_balance ?? config?.min_recommend_balance ?? 3000;
  // 게이지: 추천 기준선(3,000원)을 1/4 지점에 두고, 기준의 4배 이상이면 가득 찬 것으로 그린다. 실제 값은 큰 숫자가 말한다.
  const gaugeMax = minRec * 4;
  const fill = Math.min(1, Math.max(0, (vault?.balance ?? 0) / gaugeMax));
  const low = Boolean(vault && !vault.recommended);

  return (
    <section className="panel" data-testid="vault-panel">
      <div className="panel-head">
        <h2>광고비 금고</h2>
        <span className="panel-sub">맡겨 두고, 손님이 코스로 결제할 때만 나가요</span>
      </div>

      <div className="vault-bal">
        <span className="fig-k">금고 잔액 (누구나 확인 가능)</span>
        <b className="fig-v" data-testid="vault-balance">
          {won(vault?.balance ?? 0)}
        </b>
      </div>
      <div className={`gauge ${low ? "is-low" : ""}`} aria-hidden="true">
        <div className="gauge-track">
          <i style={{ width: `${fill * 100}%` }} />
        </div>
        <span className="gauge-line" style={{ left: "25%" }} />
        <span className="gauge-label" style={{ left: "25%" }}>
          추천 기준 {num(minRec)}원
        </span>
      </div>
      <div className="vault-st">
        {vault ? (
          vault.recommended ? (
            <>
              <span className="st ok">추천에 노출 중</span>
              <p className="fine">기준 {num(minRec)}원 이상 남아 있어 관광객 코스에 보여요.</p>
            </>
          ) : (
            <>
              <span className="st off">추천에서 빠짐</span>
              <p className="fine">{num(minRec)}원보다 적게 남았어요. 다시 채우면 코스에 돌아갑니다.</p>
            </>
          )
        ) : (
          <>
            <span className="st mute">금고 없음</span>
            <p className="fine">첫 예치를 하면 금고가 만들어집니다.</p>
          </>
        )}
      </div>

      <dl className="kv">
        <dt>가게 지갑 토큰</dt>
        <dd>{won(dash?.wallet_token_balance ?? null)}</dd>
        {vault && (
          <>
            <dt>금고 계정</dt>
            <dd>
              <a href={vault.explorer_url} target="_blank" rel="noreferrer">
                탐색기에서 보기
              </a>
            </dd>
          </>
        )}
      </dl>

      <div className="vault-ops">
        <div className="op">
          <span>예치</span>
          <input
            type="number"
            min={1}
            step={1000}
            value={dep}
            onChange={(e) => setDepositAmt(Number(e.target.value))}
            aria-label="예치 금액"
            data-testid="deposit-amount"
          />
          <button className="btn" disabled={!signer || busy || !(dep > 0)} onClick={() => run("deposit", dep)} data-testid="deposit-btn">
            예치
          </button>
        </div>
        <div className="op">
          <span>인출</span>
          <input
            type="number"
            min={0}
            step={500}
            value={wd}
            onChange={(e) => setWithdrawAmt(Number(e.target.value))}
            aria-label="인출 금액"
            data-testid="withdraw-amount"
          />
          <div className="row">
            <button className="btn small quiet" onClick={() => setWithdrawAmt(vault?.balance ?? 0)} disabled={!vault}>
              전액
            </button>
            <button
              className="btn ghost"
              disabled={!signer || busy || !vault || !(wd > 0) || wd > (vault?.balance ?? 0)}
              onClick={() => run("withdraw", wd)}
              data-testid="withdraw-btn"
            >
              가게 키로 인출
            </button>
          </div>
        </div>
        {!signer && <p className="fine">예치와 인출은 이 가게 지갑을 연결하거나, 아래 시연 도구에서 데모 서명을 골라야 합니다.</p>}
        {tx && (
          <div className={`banner ${tx.kind === "ok" ? "ok" : tx.kind === "err" ? "bad" : "info"}`} data-testid="vault-tx-status">
            {tx.kind === "busy" && <span className="spin" />} {tx.text}
            {tx.sig && (
              <a className="small" style={{ display: "block", marginTop: 3 }} href={explorerTx(explorerTpl, tx.sig)} target="_blank" rel="noreferrer">
                탐색기에서 거래 보기
              </a>
            )}
          </div>
        )}
      </div>

      {config?.demo_sign && (
        <div className="verify">
          <div className="verify-head">
            <div>
              <b>인출 권한 확인</b>
              <span>플랫폼 운영 키로 이 금고의 인출을 요청합니다. 프로그램이 거절해야 정상이에요.</span>
            </div>
            <button className="btn small bad" disabled={attemptBusy || !vault} onClick={platformAttempt} data-testid="platform-withdraw-btn">
              {attemptBusy ? <span className="spin" /> : null} 플랫폼 키로 인출 시도
            </button>
          </div>
          {attempt &&
            (attempt.verified ? (
              <div className="banner ok" data-testid="platform-withdraw-result">
                거절됨: {attempt.program_error ? `${attempt.program_error.code} ${attempt.program_error.name}` : "프로그램 거절"}
                <span className="small">
                  금고 잔액 그대로 (시도 전 {won(attempt.vault_balance_before)}, 시도 뒤 {won(attempt.vault_balance_after)})
                </span>
                {attempt.log_line && <span className="small">{attempt.log_line}</span>}
              </div>
            ) : attempt.rejected ? (
              <div className="banner warn" data-testid="platform-withdraw-result">
                확인 실패: 거래는 실패했지만 6006 Unauthorized와 금고 잔액 그대로를 함께 확인하지 못했습니다. 다시 시도해 주세요.
                <span className="small">
                  {attempt.program_error ? `오류 ${attempt.program_error.code} ${attempt.program_error.name}. ` : ""}시도 전 {won(attempt.vault_balance_before)}, 시도 뒤{" "}
                  {won(attempt.vault_balance_after)}
                </span>
                {attempt.log_line && <span className="small">{attempt.log_line}</span>}
              </div>
            ) : (
              <div className="banner bad" data-testid="platform-withdraw-result">
                경고: 플랫폼 키 인출이 거절되지 않았습니다 (일어나면 안 되는 일)
              </div>
            ))}
          {platform && (
            <p className="fine" data-testid="platform-share">
              플랫폼 누적 몫 {won(platform.cumulative_share)}
              {attempt?.verified ? ", 인출 시도 뒤에도 그대로" : ""}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// ───────────── 주문 QR ─────────────

function OrderPanel({ merchantId, hasVault, onPaid }: { merchantId: string; hasVault: boolean; onPaid: () => void }) {
  const { config } = useAppConfig();
  const [amount, setAmount] = useState(30000);
  const [ttl, setTtl] = useState<number>(300);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"solana" | "web">("solana");
  const [tamper, setTamper] = useState<{ rejected: boolean; reason: string } | null>(null);
  const [tamperBusy, setTamperBusy] = useState(false);
  const now = useNow();
  const poll = usePolling<OrderResponse>(order ? `/api/orders/${order.order_id}` : null, 1500);

  // ── 주문 지켜보기 (lib/payWatch.ts, Codex 4f): 한 번 paid면 영수증 고정, 시도는 seq로, 60초 팝업은 (주문, seq)에 묶는다 ──
  const [watch, setWatchState] = useState<OrderWatch | null>(null);
  const watchRef = useRef<OrderWatch | null>(null);
  const setWatch = (w: OrderWatch | null) => {
    watchRef.current = w;
    setWatchState(w);
  };
  const view = viewOf(watch);
  const status = statusOf(watch, now) ?? order?.status;
  const receipt = view?.receipt ?? null;
  const issued = watch?.issued ?? null;

  // ── 결제 막힘 팝업 (ADR-016). seq: 그 팝업을 만든 시도 번호 (rejected·timeout) ──
  const [block, setBlock] = useState<{ copy: BlockCopy; kind: "rejected" | "timeout" | "insecure"; code: string | null; seq?: number } | null>(null);
  const [pcOnly, setPcOnly] = useState(false); // "PC에서만 시연" — 이 화면에서는 https 아님 팝업을 다시 띄우지 않는다

  useEffect(() => {
    setOrder(null);
    setErr(null);
    setTamper(null);
    setBlock(null);
  }, [merchantId]);
  useEffect(() => {
    if (config) setTtl(config.order_ttl.default);
  }, [config]);
  useEffect(() => {
    if (status === "paid") onPaid();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // 주문이 바뀌면 새로 지켜본다 (아래 폴링 반영 effect보다 먼저 둔다).
  useEffect(() => {
    setWatch(order ? newWatch(order.order_id) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.order_id]);

  // 폴링 응답 반영. 새 시도(seq 증가)면 이전 시도의 팝업(거절·60초)을 닫고, 거절이면 새 팝업을 띄운다.
  useEffect(() => {
    const r = poll.data;
    const w = watchRef.current;
    if (!r || !w) return;
    const { watch: next, events } = applyResponse(w, r, Math.floor(Date.now() / 1000));
    if (next === w) return;
    setWatch(next);
    for (const { attempt: a } of events) {
      const c = a.kind === "rejected" ? attemptCopy(a) : null;
      if (c) setBlock({ copy: c, kind: "rejected", code: a.code, seq: a.seq });
      else setBlock((b) => (b?.kind === "rejected" || b?.kind === "timeout" ? null : b));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.data]);

  // 60초 확인 팝업: 열린 팝업이 더는 맞지 않으면(새 시도·결제 완료·만료) 닫고, 최신 issued 시도가 60초를 넘겼으면 한 번 띄운다.
  useEffect(() => {
    const w = watchRef.current;
    setBlock((b) => (b?.kind === "timeout" && !timeoutValid(w, b.seq ?? -1, now) ? null : b));
    const due = timeoutDue(w, now);
    if (due !== null && w) {
      setWatch(markTimeoutShown(w, due));
      setBlock({ copy: issuedTimeoutCopy(), kind: "timeout", code: null, seq: due });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, watch]);

  async function create() {
    setBusy(true);
    setErr(null);
    setTamper(null);
    setBlock(null);
    try {
      const r = await api<{ order: OrderView }>("/api/orders", { method: "POST", json: { merchant_id: merchantId, amount, ttl_seconds: ttl } });
      setOrder(r.order);
      setTab("solana");
      if (!r.order.solana_pay_url.startsWith("solana:https://") && !pcOnly) {
        setBlock({ copy: insecureQrCopy(r.order.solana_pay_url), kind: "insecure", code: null });
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function tamperTry() {
    if (!order) return;
    setTamperBusy(true);
    try {
      setTamper(await api("/api/demo/tamper-attempt", { method: "POST", json: { order_id: order.order_id, tamper: "amount" } }));
    } catch (e) {
      setTamper({ rejected: false, reason: (e as Error).message });
    } finally {
      setTamperBusy(false);
    }
  }

  const remain = order ? Math.max(0, order.expires_at - now) : 0;
  const ttlTest = config?.order_ttl.test ?? 3;
  const ttlDefault = config?.order_ttl.default ?? 300;
  const solanaHttps = order?.solana_pay_url.startsWith("solana:https://");
  const waitingIssued = Boolean(issued && status === "pending" && remain > 0);

  const blockActions: PayBlockAction[] = [];
  if (block?.kind === "insecure") {
    blockActions.push({
      label: "PC에서만 시연 (다시 띄우지 않기)",
      testId: "pay-block-pc-only",
      onClick: () => {
        setPcOnly(true);
        setBlock(null);
      },
    });
  } else if (block?.code === "ORDER_EXPIRED") {
    blockActions.push({
      label: "새 QR 만들기",
      testId: "pay-block-new-qr",
      onClick: () => {
        setBlock(null);
        void create();
      },
    });
  } else if (block?.code === "REWARD_UNAVAILABLE" && status === "pending") {
    blockActions.push({
      label: "웹 결제 QR 보기",
      testId: "pay-block-web-qr",
      onClick: () => {
        setTab("web");
        setBlock(null);
      },
    });
  } else if (block?.code === "ORDER_ALREADY_PAID" && receipt) {
    blockActions.push({
      label: "영수증 보기",
      testId: "pay-block-receipt",
      onClick: () => {
        setBlock(null);
        document.querySelector('[data-testid="qr-area"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
      },
    });
  }

  return (
    <section className="panel" data-testid="order-panel">
      <div className="panel-head">
        <h2>주문 QR</h2>
        <span className="panel-sub">한 번만 쓰는 QR이에요. 주문 번호와 금액, 만료 시각이 정해집니다</span>
      </div>
      <div className="order-form">
        <label className="amt-field">
          <input
            type="number"
            min={1000}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            aria-label="주문 금액"
            data-testid="order-amount"
          />
          <span>원</span>
        </label>
        <div className="seg" role="radiogroup" aria-label="QR 유효 시간">
          <label>
            <input type="radio" name="ttl" checked={ttl === ttlDefault} onChange={() => setTtl(ttlDefault)} /> {ttlDefault}초
          </label>
          <label>
            <input type="radio" name="ttl" checked={ttl === ttlTest} onChange={() => setTtl(ttlTest)} data-testid="ttl-test" /> {ttlTest}초 (만료 시험)
          </label>
        </div>
        <button className="btn" onClick={create} disabled={busy || !hasVault} data-testid="create-order-btn">
          QR 만들기
        </button>
      </div>
      {!hasVault && (
        <p className="fine" style={{ marginTop: 8 }}>
          금고에 먼저 예치해야 주문을 만들 수 있어요.
        </p>
      )}
      {err && (
        <div className="banner bad" style={{ marginTop: 12 }}>
          {err}
        </div>
      )}

      {!order && <div className="qr-empty-state">금액을 정하고 QR을 만들면 여기에 크게 보여요</div>}

      {order && (
        <div className="qr-area" data-testid="qr-area">
          <div className="qr-top">
            <div>
              <span className="qr-amt">{won(order.amount)}</span>
              <span className="qr-ord">주문 {order.order_id.slice(-6)}</span>
            </div>
            <div>
              {status === "paid" ? (
                <span className="st ok">결제 완료</span>
              ) : status === "expired" || remain === 0 ? (
                <span className="st off">만료됨</span>
              ) : (
                <span className="timer" data-testid="order-timer">
                  남은 시간 {Math.floor(remain / 60)}:{String(remain % 60).padStart(2, "0")}
                </span>
              )}
            </div>
          </div>
          {status === "pending" && remain > 0 && (
            <div className={`ttl ${remain <= 30 ? "is-low" : ""}`}>
              <i style={{ transform: `scaleX(${Math.min(1, remain / Math.max(1, order.ttl_seconds))})` }} />
            </div>
          )}

          {status === "paid" && receipt ? (
            <div className="qr-done">
              <div className="done" role="status">
                <span className="done-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.2 4.2L19 7" />
                  </svg>
                </span>
                <b>결제 완료</b>
                <span>온체인 주문 기록으로 확인했어요</span>
              </div>
              <SplitReceiptCard receipt={receipt} viewer="merchant" />
            </div>
          ) : (
            <>
              <div className="seg qr-tabs" role="tablist" aria-label="QR 종류">
                <button role="tab" aria-selected={tab === "solana"} className={tab === "solana" ? "on" : ""} onClick={() => setTab("solana")}>
                  Solana Pay QR
                </button>
                <button role="tab" aria-selected={tab === "web"} className={tab === "web" ? "on" : ""} onClick={() => setTab("web")}>
                  웹 결제 QR
                </button>
              </div>
              {tab === "solana" ? (
                <div className="qr-big">
                  <div className={`qr-frame ${status === "pending" && remain > 0 ? "is-wait" : ""}`}>
                    <QrCode value={order.solana_pay_url} size={280} />
                  </div>
                  <span className="fine">Phantom 앱 카메라로 읽어 주세요</span>
                  <div className="url">{order.solana_pay_url}</div>
                  {!solanaHttps && (
                    <div className="banner warn small">
                      휴대폰 지갑은 https 주소만 엽니다. 휴대폰 시연은 HTTPS 터널 주소(PUBLIC_BASE_URL)로 이 화면을 여세요.
                    </div>
                  )}
                </div>
              ) : (
                <div className="qr-big">
                  <div className="qr-pair">
                    <div className={`qr-frame ${status === "pending" && remain > 0 ? "is-wait" : ""}`}>
                      <QrCode value={order.phantom_browse_url} size={190} label="1. Phantom 앱에서 바로 열기" />
                    </div>
                    <div className="qr-frame">
                      <QrCode value={order.web_pay_url} size={190} label="2. 일반 카메라로 웹 결제 화면" />
                    </div>
                  </div>
                  <a className="url" href={order.web_pay_url} target="_blank" rel="noreferrer">
                    {order.web_pay_url}
                  </a>
                </div>
              )}
              {waitingIssued ? (
                <div className="pb-status" role="status" data-testid="pay-issued-status">
                  <span className="spin" />
                  <span>
                    손님 휴대폰에 결제 내용이 떴어요. 승인을 기다리는 중
                    {issued?.account ? <span className="pb-status-sub">지갑 {issued.account}</span> : null}
                  </span>
                </div>
              ) : status === "pending" && remain > 0 ? (
                <div className="qr-wait">
                  <span className="pulse" aria-hidden="true" />
                  결제를 기다리는 중이에요. 온체인 주문 기록이 생기면 바로 영수증이 떠요
                </div>
              ) : null}
              {config?.demo_sign && status === "pending" && remain > 0 && (
                <div className="verify">
                  <div className="verify-head">
                    <div>
                      <b>변조 거절 확인</b>
                      <span>금액을 바꾼 거래를 보내 봅니다. 거절되어야 정상이에요.</span>
                    </div>
                    <button className="btn small bad" onClick={tamperTry} disabled={tamperBusy} data-testid="tamper-btn">
                      {tamperBusy ? <span className="spin" /> : null} 변조 거래 보내기
                    </button>
                  </div>
                  {tamper && (
                    <p className={`verify-out ${tamper.rejected ? "is-ok" : ""}`} data-testid="tamper-result">
                      {tamper.rejected ? "거절됨: 공동 서명 검증 실패 (주문 내용이 바뀐 거래)" : `확인 필요: ${tamper.reason}`}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          {status === "paid" && !receipt && (
            <p className="fine">
              <span className="spin" /> 영수증 불러오는 중
            </p>
          )}
        </div>
      )}
      <PayBlockDialog
        copy={block?.copy ?? null}
        onClose={() => setBlock(null)}
        actions={blockActions}
        fallbackFocus={() => document.querySelector<HTMLElement>('[data-testid="create-order-btn"]')}
      />
    </section>
  );
}

// ───────────── 성과 리포트 ─────────────

function ReportPanel({ dash, error }: { dash: Dashboard | null; error: string | null }) {
  const s = dash?.stats;
  const orders = useMemo(() => dash?.recent_orders ?? [], [dash]);
  return (
    <section className="panel report" data-testid="report-panel">
      <div className="panel-head">
        <h2>결제와 광고비 성과</h2>
        {dash?.vault && (
          <a className="small" href={dash.vault.explorer_url} target="_blank" rel="noreferrer">
            온체인 금고 기록 (MerchantVault)
          </a>
        )}
      </div>
      {error && (
        <div className="banner bad" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {dash?.summary ? (
        <p className="report-sum" data-testid="report-summary">
          {dash.summary}
        </p>
      ) : (
        <p className="fine" style={{ marginBottom: 18 }}>
          아직 코스 보상 결제가 없어요.
        </p>
      )}
      {s && (
        <>
          <div className="figs c4" style={{ "--cols": 4 } as CSSProperties}>
            <div className="fig">
              <span className="fig-k">신규 손님</span>
              <b className="fig-v" data-testid="stat-new">
                {num(s.new_visitors)}명
              </b>
              <span className="fig-s">방문 1회차</span>
            </div>
            <div className="fig">
              <span className="fig-k">재방문 결제</span>
              <b className="fig-v" data-testid="stat-repeat">
                {num(s.repeat_payments)}건
              </b>
              <span className="fig-s">2회차부터</span>
            </div>
            <div className="fig">
              <span className="fig-k">코스로 생긴 매출</span>
              <b className="fig-v">{won(s.reward_sales)}</b>
            </div>
            <div className="fig">
              <span className="fig-k">나간 광고비 누적</span>
              <b className="fig-v">{won(s.total_ad_fee)}</b>
            </div>
          </div>
          <div className="figs is-mini" style={{ "--cols": 3 } as CSSProperties}>
            <div className="fig">
              <span className="fig-k">총 예치</span>
              <b className="fig-v">{won(s.total_deposited)}</b>
            </div>
            <div className="fig">
              <span className="fig-k">돌려받은 보증금</span>
              <b className="fig-v">{won(s.total_withdrawn)}</b>
            </div>
            <div className="fig">
              <span className="fig-k">전체 결제 (코스 밖 포함)</span>
              <b className="fig-v">{num(s.payments)}건</b>
            </div>
          </div>
        </>
      )}
      {orders.length > 0 && (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>시각</th>
                <th>주문</th>
                <th className="r">금액</th>
                <th>상태</th>
                <th className="r">광고비</th>
                <th>방문</th>
                <th>거래</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.order_id}>
                  <td>{shortTime(o.created_at)}</td>
                  <td>{o.order_id.slice(-6)}</td>
                  <td className="r">{won(o.amount)}</td>
                  <td>
                    {o.receipt ? (
                      <span className="st ok">결제</span>
                    ) : o.status === "expired" ? (
                      <span className="st off">만료</span>
                    ) : (
                      <span className="st mute">대기</span>
                    )}
                  </td>
                  <td className="r">{o.receipt ? won(o.receipt.ad_fee) : ""}</td>
                  <td>{o.receipt ? (o.receipt.visit_seq === 1 ? "신규" : `재방문 ${o.receipt.visit_seq}회차`) : ""}</td>
                  <td>
                    {o.receipt?.explorer_url ? (
                      <a href={o.receipt.explorer_url} target="_blank" rel="noreferrer">
                        탐색기
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="fine report-foot">
        신규와 재방문 숫자는 서버 DB가 아니라 온체인 방문 기록(가게와 지갑별 결제 횟수)에서 읽습니다. <Link href="/tourist">관광객 화면 보기</Link>
      </p>
    </section>
  );
}
