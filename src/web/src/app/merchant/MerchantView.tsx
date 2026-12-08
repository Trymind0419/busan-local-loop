"use client";
// 가게 화면 (/merchant?m=merchant-a) — features §4.1: 금고 예치·인출(플랫폼 키 거절 포함), 주문 QR(300초/3초),
// 실시간 결제 결과(스플릿 영수증), 성과 리포트(온체인 신규/재방문).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Transaction } from "@solana/web3.js";
import { TopBar } from "@/components/TopBar";
import { WalletBar } from "@/components/WalletBar";
import { useAppConfig, useSigner, type Signer } from "@/components/Providers";
import { QrCode } from "@/components/QrCode";
import { SplitReceiptCard } from "@/components/SplitReceiptCard";
import { PayBlockDialog, type PayBlockAction } from "@/components/PayBlockDialog";
import { attemptCopy, insecureQrCopy, issuedTimeoutCopy, type BlockCopy } from "@/lib/payBlock";
import { applyResponse, markTimeoutShown, newWatch, statusOf, timeoutDue, timeoutValid, viewOf, type OrderWatch } from "@/lib/payWatch";
import type { Dashboard, MerchantListItem, OrderResponse, OrderView } from "@/lib/types";
import { api, b64ToBytes, fmtTime, num, short, won } from "@/lib/client/util";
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
    <main className="page">
      <TopBar active="merchant" />
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="spread" style={{ flexWrap: "wrap", gap: 12 }}>
          <div className="tabs" style={{ marginBottom: 0, minWidth: 320 }}>
            {(merchants.data?.merchants ?? []).map((m) => (
              <button key={m.id} className={m.id === merchantId ? "on" : ""} onClick={() => router.replace(`/merchant?m=${m.id}`)}>
                {m.name}
              </button>
            ))}
          </div>
          <WalletBar
            signer={signer}
            demoKey={demoKey}
            setDemoKey={setDemoKey}
            demoChoices={demoChoices}
            hint="예치·인출은 가게 지갑이 직접 서명합니다"
          />
        </div>
        {mismatch && current && (
          <div className="banner warn" style={{ marginTop: 10 }}>
            {current.name} 지갑({current.wallet.slice(0, 4)}…)으로 바꿔 주세요 — 지금 서명 지갑은 {short(signer!.address)}입니다
          </div>
        )}
      </div>

      <div className="grid two">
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
        <OrderPanel merchantId={merchantId} hasVault={Boolean(dash.data?.vault)} onPaid={() => void dash.reload()} />
      </div>

      <ReportPanel dash={dash.data} error={dash.error} />
    </main>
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

  return (
    <section className="card" data-testid="vault-panel">
      <div className="card-head">
        <h2>광고비 금고 (보증금)</h2>
        {vault ? (
          vault.recommended ? (
            <span className="badge on">추천 노출 중 (≥ {num(vault.min_recommend_balance)})</span>
          ) : (
            <span className="badge off">추천 노출 중단 (&lt; {num(vault.min_recommend_balance)})</span>
          )
        ) : (
          <span className="badge">금고 없음 — 첫 예치 전</span>
        )}
      </div>
      <div className="spread">
        <div>
          <div className="muted small">금고 잔액 (누구나 확인 가능)</div>
          <div className="big-num" data-testid="vault-balance">
            {won(vault?.balance ?? 0)}
          </div>
        </div>
        <div className="stack" style={{ alignItems: "flex-end" }}>
          <span className="muted small">가게 지갑 토큰 {won(dash?.wallet_token_balance ?? null)}</span>
          {vault && (
            <a className="small" href={vault.explorer_url} target="_blank" rel="noreferrer">
              금고 계정 보기 ↗
            </a>
          )}
        </div>
      </div>

      <div className="stack" style={{ marginTop: 12 }}>
        <div className="row">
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
        <div className="row">
          <input
            type="number"
            min={0}
            step={500}
            value={wd}
            onChange={(e) => setWithdrawAmt(Number(e.target.value))}
            aria-label="인출 금액"
            data-testid="withdraw-amount"
          />
          <button className="btn ghost small" onClick={() => setWithdrawAmt(vault?.balance ?? 0)} disabled={!vault}>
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
        {!signer && <div className="muted small">예치·인출은 이 가게 지갑을 연결(또는 데모 서명 선택)해야 합니다.</div>}
        {tx && (
          <div className={`banner ${tx.kind === "ok" ? "ok" : tx.kind === "err" ? "bad" : "info"}`} data-testid="vault-tx-status">
            {tx.kind === "busy" && <span className="spin" />} {tx.text}
            {tx.sig && (
              <a className="small" href={explorerTx(explorerTpl, tx.sig)} target="_blank" rel="noreferrer">
                거래 보기 ↗
              </a>
            )}
          </div>
        )}
      </div>

      {config?.demo_sign && (
        <div className="stack" style={{ marginTop: 14, borderTop: "1px dashed var(--line)", paddingTop: 12 }}>
          <div className="spread">
            <div>
              <h3>인출 권한 확인 (시연 5)</h3>
              <div className="muted small">플랫폼 운영 키로 이 금고의 인출을 요청합니다. 프로그램이 거절해야 정상입니다.</div>
            </div>
            <button className="btn bad" disabled={attemptBusy || !vault} onClick={platformAttempt} data-testid="platform-withdraw-btn">
              {attemptBusy ? <span className="spin" /> : null} 플랫폼 키로 인출 시도
            </button>
          </div>
          {attempt &&
            (attempt.verified ? (
              <div className="banner ok" data-testid="platform-withdraw-result">
                거절됨 — {attempt.program_error ? `${attempt.program_error.code} ${attempt.program_error.name}` : "프로그램 거절"} · 금고{" "}
                {won(attempt.vault_balance_before)} → {won(attempt.vault_balance_after)} (그대로)
                {attempt.log_line && <span className="small">{attempt.log_line}</span>}
              </div>
            ) : attempt.rejected ? (
              <div className="banner warn" data-testid="platform-withdraw-result">
                확인 실패 — 거래는 실패했지만 6006 Unauthorized와 금고 잔액 그대로를 함께 확인하지 못했습니다. 다시 시도해 주세요.
                <span className="small">
                  {attempt.program_error ? `오류 ${attempt.program_error.code} ${attempt.program_error.name} · ` : ""}금고 {won(attempt.vault_balance_before)} →{" "}
                  {won(attempt.vault_balance_after)}
                  {attempt.log_line ? ` · ${attempt.log_line}` : ""}
                </span>
              </div>
            ) : (
              <div className="banner bad" data-testid="platform-withdraw-result">경고: 플랫폼 키 인출이 거절되지 않았습니다 (일어나면 안 되는 일)</div>
            ))}
          {platform && (
            <div className="muted small" data-testid="platform-share">
              플랫폼 누적 몫 {won(platform.cumulative_share)}
              {attempt?.verified ? " — 인출 시도 뒤에도 그대로" : ""}
            </div>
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
    <section className="card" data-testid="order-panel">
      <div className="card-head">
        <h2>주문 QR 만들기</h2>
        <span className="muted small">1회용 · 주문 번호·금액·만료가 확정됩니다</span>
      </div>
      <div className="row">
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
        <label className="row small">
          <input type="radio" name="ttl" checked={ttl === ttlDefault} onChange={() => setTtl(ttlDefault)} /> {ttlDefault}초
        </label>
        <label className="row small">
          <input type="radio" name="ttl" checked={ttl === ttlTest} onChange={() => setTtl(ttlTest)} data-testid="ttl-test" /> {ttlTest}초 (만료 시험)
        </label>
        <button className="btn" onClick={create} disabled={busy || !hasVault} data-testid="create-order-btn">
          QR 만들기
        </button>
      </div>
      {!hasVault && <div className="muted small" style={{ marginTop: 6 }}>금고에 먼저 예치해야 주문을 만들 수 있습니다.</div>}
      {err && <div className="banner bad" style={{ marginTop: 10 }}>{err}</div>}

      {order && (
        <div className="stack" style={{ marginTop: 12 }} data-testid="qr-area">
          <div className="spread">
            <div>
              <b>{won(order.amount)}</b> · 주문 <code>{order.order_id.slice(-6)}</code>
            </div>
            <div>
              {status === "paid" ? (
                <span className="badge on">결제 완료</span>
              ) : status === "expired" || remain === 0 ? (
                <span className="badge off">만료됨</span>
              ) : (
                <span className="timer" data-testid="order-timer">
                  남은 시간 {Math.floor(remain / 60)}:{String(remain % 60).padStart(2, "0")}
                </span>
              )}
            </div>
          </div>

          {status === "paid" && receipt ? (
            <SplitReceiptCard receipt={receipt} viewer="merchant" />
          ) : (
            <>
              <div className="tabs">
                <button className={tab === "solana" ? "on" : ""} onClick={() => setTab("solana")}>
                  Solana Pay QR
                </button>
                <button className={tab === "web" ? "on" : ""} onClick={() => setTab("web")}>
                  웹 결제 QR
                </button>
              </div>
              {tab === "solana" ? (
                <div className="stack" style={{ alignItems: "center" }}>
                  <QrCode value={order.solana_pay_url} size={220} label="Phantom 카메라·스캐너로 읽기" />
                  <div className="url">{order.solana_pay_url}</div>
                  {!solanaHttps && (
                    <div className="banner warn small">
                      휴대폰 지갑은 https 주소만 엽니다. 휴대폰 시연은 HTTPS 터널 주소(PUBLIC_BASE_URL)로 이 화면을 여세요.
                    </div>
                  )}
                </div>
              ) : (
                <div className="stack" style={{ alignItems: "center" }}>
                  <div className="qr-pair">
                    <QrCode value={order.phantom_browse_url} size={170} label="① Phantom 앱에서 바로 열기" />
                    <QrCode value={order.web_pay_url} size={170} label="② 일반 카메라 → 웹 결제 화면" />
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
                    {issued?.account ? <span className="pb-status-sub"> · 지갑 {issued.account}</span> : null}
                  </span>
                </div>
              ) : (
                <div className="muted small">
                  {status === "pending" && remain > 0 ? (
                    <>
                      <span className="spin" /> 결제를 기다리는 중 — 온체인 주문 기록이 생기면 바로 영수증이 뜹니다
                    </>
                  ) : null}
                </div>
              )}
              {config?.demo_sign && status === "pending" && remain > 0 && (
                <div className="row">
                  <button className="btn ghost small" onClick={tamperTry} disabled={tamperBusy} data-testid="tamper-btn">
                    {tamperBusy ? <span className="spin" /> : null} 변조 거절 확인 (금액을 바꾼 거래 보내기)
                  </button>
                  {tamper && (
                    <span className={`small ${tamper.rejected ? "" : "muted"}`} data-testid="tamper-result">
                      {tamper.rejected ? "✔ 거절됨 — 공동 서명 검증 실패 (주문 내용이 바뀐 거래)" : `확인 필요: ${tamper.reason}`}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
          {status === "paid" && !receipt && <div className="muted">영수증 불러오는 중…</div>}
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
    <section className="card" style={{ marginTop: 14 }} data-testid="report-panel">
      <div className="card-head">
        <h2>결제·광고비 성과 리포트</h2>
        {dash?.vault && (
          <a className="small" href={dash.vault.explorer_url} target="_blank" rel="noreferrer">
            온체인 금고 기록 (MerchantVault) ↗
          </a>
        )}
      </div>
      {error && <div className="banner bad">{error}</div>}
      {dash?.summary ? (
        <div className="summary" data-testid="report-summary">
          {dash.summary}
        </div>
      ) : (
        <div className="muted">아직 코스 보상 결제가 없습니다.</div>
      )}
      {s && (
        <div className="stats" style={{ marginTop: 10 }}>
          <div className="stat hl">
            <div className="v" data-testid="stat-new">{num(s.new_visitors)}명</div>
            <div className="k">신규 손님 (방문 1회차)</div>
          </div>
          <div className="stat hl">
            <div className="v" data-testid="stat-repeat">{num(s.repeat_payments)}건</div>
            <div className="k">재방문 결제 (2회차+)</div>
          </div>
          <div className="stat">
            <div className="v">{won(s.reward_sales)}</div>
            <div className="k">코스로 생긴 매출</div>
          </div>
          <div className="stat">
            <div className="v">{won(s.total_ad_fee)}</div>
            <div className="k">차감된 광고비 누적</div>
          </div>
          <div className="stat">
            <div className="v">{won(s.total_deposited)}</div>
            <div className="k">총 예치</div>
          </div>
          <div className="stat">
            <div className="v">{won(s.total_withdrawn)}</div>
            <div className="k">돌려받은 보증금</div>
          </div>
          <div className="stat">
            <div className="v">{num(s.payments)}건</div>
            <div className="k">전체 결제 (코스 밖 포함)</div>
          </div>
        </div>
      )}
      {orders.length > 0 && (
        <div className="list" style={{ marginTop: 12 }}>
          {orders.map((o) => (
            <div className="list-item" key={o.order_id}>
              <span>
                {fmtTime(o.created_at)} · 주문 <code>{o.order_id.slice(-6)}</code> · {won(o.amount)}
              </span>
              <span className="row">
                {o.receipt ? (
                  <>
                    <span className="badge on">결제</span>
                    <span className="small">광고비 {won(o.receipt.ad_fee)}</span>
                    <span className={`badge ${o.receipt.visit_seq === 1 ? "new" : "repeat"}`}>
                      {o.receipt.visit_seq === 1 ? "신규" : `재방문 ${o.receipt.visit_seq}회차`}
                    </span>
                    {o.receipt.explorer_url && (
                      <a className="small" href={o.receipt.explorer_url} target="_blank" rel="noreferrer">
                        거래 ↗
                      </a>
                    )}
                  </>
                ) : (
                  <span className={`badge ${o.status === "expired" ? "off" : ""}`}>{o.status === "expired" ? "만료" : "대기"}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="muted small" style={{ marginTop: 8 }}>
        신규/재방문 숫자는 서버 DB가 아니라 온체인 방문 기록(가게 × 지갑 결제 횟수)에서 읽습니다. <Link href="/tourist">관광객 화면 →</Link>
      </div>
    </section>
  );
}
