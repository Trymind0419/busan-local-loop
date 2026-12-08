"use client";
// 스플릿 정산 영수증 — 한 거래 안에서 가게는 전액을 받고, 광고비는 금고에서 따로 나갔다는 것을 한 장으로 (orders §3.2).
// 배분 막대는 홈페이지 ④와 같은 부품(SplitBar). 영수증이 뜰 때 한 번 차오른다.
import type { Receipt } from "@/lib/types";
import { short, won } from "@/lib/client/util";
import { SplitBar } from "./SplitBar";
import { shortTime, visitLabel } from "./art";

const SPLIT_LABEL = { creator: "코스 제작자", points: "관광객 포인트", platform: "플랫폼" } as const;

export function SplitReceiptCard({ receipt, viewer }: { receipt: Receipt; viewer: "merchant" | "tourist" }) {
  const r = receipt;
  const pct = (r.ad_fee_bps / 100).toFixed(0);
  return (
    <article className="rc" data-testid="split-receipt">
      <header className="rc-head">
        <div>
          <span className="rc-kicker">스플릿 정산 영수증</span>
          <b className="rc-shop">{r.merchant.name}</b>
        </div>
        <div className="rc-meta">
          주문 {r.order_id.slice(-6)}
          <br />
          {shortTime(r.paid_at)}
        </div>
      </header>

      <div className="rc-main">
        <span>가게 수령</span>
        <span>
          <b>+{won(r.merchant_received)}</b>
          <em>전액</em>
        </span>
      </div>

      {r.ad_fee > 0 ? (
        <div className="rc-split">
          <div className="rc-split-t">
            <span>
              광고비가 이렇게 나뉘었어요
              <small>결제액의 {pct}%, 가게 금고에서 나감</small>
            </span>
            <b>−{won(r.ad_fee)}</b>
          </div>
          <SplitBar
            animate
            items={r.splits.map((s) => {
              const mine = viewer === "tourist" && s.role === "points";
              return { role: s.role, label: mine ? "내 포인트" : SPLIT_LABEL[s.role] ?? s.label, amount: s.amount, mine };
            })}
          />
        </div>
      ) : (
        <div className="rc-zero">
          <b>{r.reward_status === "no_reward_budget" ? "광고 예산이 모자라 보상 없이 결제했어요" : "코스 밖 결제라 보상이 없어요"}</b>
          광고비 0원, 금고에서 나간 돈이 없습니다
        </div>
      )}

      <dl className="rc-rows">
        <div>
          <dt>방문</dt>
          <dd>{r.visit_seq === 1 ? "첫 방문 (신규)" : `${visitLabel(r.visit_seq)} (재방문)`}</dd>
        </div>
        {r.course && (
          <div>
            <dt>코스</dt>
            <dd>{r.course.title}</dd>
          </div>
        )}
        {viewer === "merchant" && (
          <div>
            <dt>금고에 남은 광고비</dt>
            <dd>{r.vault_balance_after === null ? "확인 중" : won(r.vault_balance_after)}</dd>
          </div>
        )}
        <div>
          <dt>결제 지갑</dt>
          <dd>
            <code title={r.tourist}>{short(r.tourist)}</code>
          </dd>
        </div>
      </dl>

      <div className="rc-foot">
        {r.explorer_url ? (
          <a href={r.explorer_url} target="_blank" rel="noreferrer" data-testid="explorer-link">
            탐색기에서 거래 확인
          </a>
        ) : (
          <span className="muted">
            <span className="spin" /> 거래 확인 중
          </span>
        )}
        <span className="fine">결제액 {won(r.amount)}</span>
      </div>
    </article>
  );
}
