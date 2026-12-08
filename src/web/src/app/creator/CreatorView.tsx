"use client";
// 코스 제작자 — 예정 수익 (/creator?c=creator-1): 온체인 CreatorEscrow 누적 예정 수익과 결제 건수, 거래별 링크 (features §4.3).
import { TopBar } from "@/components/TopBar";
import { shortTime, visitLabel } from "@/components/art";
import { usePolling } from "@/lib/client/hooks";
import { num, short, won } from "@/lib/client/util";

interface Earnings {
  creator: { id: string; wallet: string; display_name: string };
  escrow: { pda: string; token_account: string; pending_amount: number; reward_payments: number; explorer_url: string };
  course: { id: string; title: string } | null;
  recent: {
    order_id: string;
    merchant_name: string;
    creator_share: number;
    amount: number;
    visit_seq: number;
    tx_signature: string | null;
    explorer_url: string | null;
    paid_at: number;
  }[];
}

/** 서버가 건별 목록을 최대 20건까지 준다 (reads.ts). */
const LIST_LIMIT = 20;

export function CreatorView({ creatorId }: { creatorId: string }) {
  const { data, error } = usePolling<Earnings>(`/api/creators/${creatorId}/earnings`, 5000);
  // 누적·건수는 온체인, 건별 목록은 결제가 확인된 주문 기록에서 온다. 잠깐 어긋나면 그 사실을 말한다 (4b 후속 ⑤).
  const behind = data && data.recent.length < LIST_LIMIT ? Math.max(0, data.escrow.reward_payments - data.recent.length) : 0;
  return (
    <>
      <TopBar active="creator" />
      <main className="page narrow">
        {error && <div className="banner bad">{error}</div>}
        {data && (
          <>
            <section className="creator-hero" data-testid="creator-card">
              <span className="eyebrow">코스 제작자</span>
              <h1>{data.creator.display_name}</h1>
              <p className="fine">
                지갑 <code>{short(data.creator.wallet)}</code>
              </p>
              <div className="earn">
                <span className="fig-k">누적 예정 수익</span>
                <b data-testid="creator-pending">{won(data.escrow.pending_amount)}</b>
                <span className="fig-s">온체인 정산 계정에 쌓인 금액이에요. 실제 지급은 다음 단계에서 엽니다.</span>
              </div>
              <div className="earn-meta">
                <b data-testid="creator-count">{num(data.escrow.reward_payments)}건</b>
                <span>내 코스로 생긴 보상 결제</span>
              </div>
              {data.course && (
                <p className="earn-course">
                  <i aria-hidden="true" />
                  {data.course.title}의 가게에서 결제가 생길 때마다 광고비의 40%가 쌓여요.
                </p>
              )}
              <p className="fine" style={{ marginTop: 14 }}>
                <a href={data.escrow.explorer_url} target="_blank" rel="noreferrer">
                  온체인 정산 기록 보기
                </a>
              </p>
            </section>

            <section className="panel creator-list">
              <h2 className="sec-title">거래별 내역</h2>
              {behind > 0 && (
                <p className="fine" style={{ marginTop: 6 }} data-testid="creator-list-behind">
                  온체인 {num(data.escrow.reward_payments)}건 가운데 {num(data.recent.length)}건의 내역을 불러왔어요. 나머지는 가게 화면이나
                  결제 화면에서 결제가 확인되면 채워집니다.
                </p>
              )}
              {data.recent.length === 0 && behind === 0 && (
                <p className="fine" style={{ marginTop: 6 }}>
                  아직 코스 보상 결제가 없어요.
                </p>
              )}
              <ul className="rows" style={{ marginTop: 6 }}>
                {data.recent.map((r) => (
                  <li key={r.order_id}>
                    <span className="r-main">
                      <b>{r.merchant_name}</b>
                      <span>{shortTime(r.paid_at)}</span>
                      <span>결제 {won(r.amount)}</span>
                      <span>{visitLabel(r.visit_seq)}</span>
                    </span>
                    <span className="r-side">
                      <b>+{num(r.creator_share)}</b>
                      {r.explorer_url && (
                        <a className="small" href={r.explorer_url} target="_blank" rel="noreferrer">
                          탐색기
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </>
  );
}
