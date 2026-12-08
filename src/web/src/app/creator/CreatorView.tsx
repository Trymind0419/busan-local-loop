"use client";
// 코스 제작자 — 예정 수익 (/creator?c=creator-1): 온체인 CreatorEscrow 누적 예정 수익과 결제 건수, 거래별 링크 (features §4.3).
import { TopBar } from "@/components/TopBar";
import { usePolling } from "@/lib/client/hooks";
import { fmtTime, num, short, won } from "@/lib/client/util";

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

export function CreatorView({ creatorId }: { creatorId: string }) {
  const { data, error } = usePolling<Earnings>(`/api/creators/${creatorId}/earnings`, 5000);
  return (
    <main className="page narrow">
      <TopBar active="creator" />
      {error && <div className="banner bad">{error}</div>}
      {data && (
        <>
          <section className="card stack" data-testid="creator-card">
            <div className="spread">
              <div>
                <div className="muted small">코스 제작자</div>
                <h1>{data.creator.display_name}</h1>
                <div className="muted small">
                  지갑 <code>{short(data.creator.wallet)}</code>
                </div>
              </div>
              <a className="small" href={data.escrow.explorer_url} target="_blank" rel="noreferrer">
                온체인 정산 기록 ↗
              </a>
            </div>
            <div className="stats">
              <div className="stat hl">
                <div className="v" data-testid="creator-pending">{won(data.escrow.pending_amount)}</div>
                <div className="k">누적 예정 수익 (실제 지급은 후속)</div>
              </div>
              <div className="stat">
                <div className="v" data-testid="creator-count">{num(data.escrow.reward_payments)}건</div>
                <div className="k">내 코스로 생긴 보상 결제</div>
              </div>
            </div>
            {data.course && (
              <div className="muted small">
                연결 코스: <b>{data.course.title}</b> · 코스 가게 결제마다 광고비의 40%가 예정 수익으로 쌓입니다
              </div>
            )}
          </section>
          <section className="card stack" style={{ marginTop: 12 }}>
            <h2>거래별 내역</h2>
            {data.recent.length === 0 && <div className="muted">아직 코스 보상 결제가 없습니다.</div>}
            <div className="list">
              {data.recent.map((r) => (
                <div className="list-item" key={r.order_id}>
                  <span>
                    {fmtTime(r.paid_at)} · {r.merchant_name} {won(r.amount)}
                    <span className={`badge ${r.visit_seq === 1 ? "new" : "repeat"}`} style={{ marginLeft: 6 }}>
                      {r.visit_seq === 1 ? "신규" : `재방문 ${r.visit_seq}회차`}
                    </span>
                  </span>
                  <span className="row" style={{ flexWrap: "nowrap", flexShrink: 0 }}>
                    <b>+{num(r.creator_share)}</b>
                    {r.explorer_url && (
                      <a className="small" href={r.explorer_url} target="_blank" rel="noreferrer">
                        거래 ↗
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
