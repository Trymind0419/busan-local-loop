"use client";
// 스플릿 정산 영수증 — 한 거래 안에서 가게는 전액을 받고, 광고비는 금고에서 따로 나갔다는 것을 한 장으로 (orders §3.2).
import type { Receipt } from "@/lib/types";
import { fmtTime, num, short, won } from "@/lib/client/util";

export function SplitReceiptCard({ receipt, viewer }: { receipt: Receipt; viewer: "merchant" | "tourist" }) {
  const r = receipt;
  const pct = (r.ad_fee_bps / 100).toFixed(0);
  const line2 =
    r.reward_status === "rewarded"
      ? { text: `금고 차감 −${won(r.ad_fee)} (결제액의 ${pct}%)`, cls: "deduct" }
      : r.reward_status === "no_reward_budget"
        ? { text: "광고 예산 부족 — 보상 없음 (광고비 0원)", cls: "muted" }
        : { text: "코스 밖 결제: 보상 없음 (광고비 0원)", cls: "muted" };
  return (
    <div className="receipt" data-testid="split-receipt">
      <div className="receipt-head">
        <span className="receipt-title">스플릿 정산 영수증</span>
        <span className="receipt-meta">
          {r.merchant.name} · 주문 {r.order_id.slice(-6)} · {fmtTime(r.paid_at)}
        </span>
      </div>
      <div className="receipt-row big">
        <span>가게 수령</span>
        <span className="plus">
          +{won(r.merchant_received)} <span className="badge solid">전액</span>
        </span>
      </div>
      <div className={`receipt-row ${line2.cls}`}>
        <span>{line2.text}</span>
      </div>
      {r.ad_fee > 0 && (
        <div className="receipt-splits">
          {r.splits.map((s) => {
            const mine = viewer === "tourist" && s.role === "points";
            return (
              <div key={s.role} className={`split ${mine ? "mine" : ""}`}>
                <span className="split-label">→ {mine ? "내 적립 포인트" : s.label}</span>
                <span className="split-amt">+{num(s.amount)}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="receipt-row">
        <span>
          방문{" "}
          <span className={`badge ${r.visit_seq === 1 ? "new" : "repeat"}`}>
            {r.visit_seq === 1 ? "신규" : `재방문 (${r.visit_seq}회차)`}
          </span>
        </span>
        {r.course && <span className="muted small">코스: {r.course.title}</span>}
      </div>
      {viewer === "merchant" && (
        <div className="receipt-row">
          <span>남은 금고</span>
          <span>{r.vault_balance_after === null ? "확인 중" : won(r.vault_balance_after)}</span>
        </div>
      )}
      <div className="receipt-foot">
        {r.explorer_url ? (
          <a href={r.explorer_url} target="_blank" rel="noreferrer" data-testid="explorer-link">
            거래 검증 (Solana Explorer) ↗
          </a>
        ) : (
          <span className="muted">거래 확인 중…</span>
        )}
        <span className="muted small">결제 지갑 {short(r.tourist)}</span>
      </div>
    </div>
  );
}
