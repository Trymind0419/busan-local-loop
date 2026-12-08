"use client";
// 관광객 화면 (/tourist) — 코스 목록·선택, 추천 가게(금고 ≥ 3,000), 내 지갑 요약 (features §4.2, reads §1·§2·§5).
import Link from "next/link";
import { useEffect, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { DemoTools, WalletBar } from "@/components/WalletBar";
import { useSigner } from "@/components/Providers";
import { COURSE_HERO, shopThumb } from "@/components/art";
import type { Course } from "@/lib/types";
import { api, num, won } from "@/lib/client/util";
import { usePolling } from "@/lib/client/hooks";

interface Summary {
  wallet: string;
  token_balance: number;
  sol_balance: number;
  points: { balance: number; earn_count: number };
  visits: { merchant_id: string; name: string; paid_count: number }[];
}

export default function TouristPage() {
  const { signer, demoKey, setDemoKey, demoChoices } = useSigner("tourist");
  const courses = usePolling<{ min_recommend_balance: number; courses: Course[] }>("/api/courses", 4000);
  const wallet = signer?.address ?? null;
  const sel = usePolling<{ course_id: string | null; expires_at: number | null }>(
    wallet ? `/api/tourist/course?wallet=${wallet}` : null,
    0,
  );
  const summary = usePolling<Summary>(wallet ? `/api/tourist/${wallet}/summary` : null, 6000);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [orderInput, setOrderInput] = useState("");

  useEffect(() => setErr(null), [wallet]);

  async function choose(courseId: string | null) {
    if (!wallet) return;
    setBusy(true);
    setErr(null);
    try {
      await api("/api/tourist/course", { method: "PUT", json: { wallet, course_id: courseId } });
      await sel.reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const min = courses.data?.min_recommend_balance ?? 3000;
  const selected = sel.data?.course_id ?? null;
  const orderOk = /^\d+$/.test(orderInput);

  return (
    <>
      <TopBar active="tourist" />
      <main className="page narrow">
        <div className="wallet-line">
          <WalletBar signer={signer} demoKey={demoKey} hint="코스를 고를 때와 결제할 때 같은 지갑을 써야 보상이 붙어요" />
        </div>

        {courses.data?.courses.map((c) => {
          const on = selected === c.id;
          const shown = c.stops.filter((s) => s.recommended);
          const hidden = c.stops.filter((s) => !s.recommended);
          return (
            <section className="course" key={c.id} data-testid="course-card">
              <div className="course-hero" style={COURSE_HERO}>
                <span className="eyebrow">{c.creator.display_name}의 코스</span>
                <h1>{c.title}</h1>
                {c.description && <p>{c.description}</p>}
              </div>
              <div className="course-body">
                <div className="spread">
                  <h2 className="sec-title">추천 가게</h2>
                  <span className="fine">광고 예산 {num(min)}원 이상인 가게만</span>
                </div>
                <ol className="stops" data-testid="recommended-list">
                  {shown.map((s) => (
                    <li className="stop" key={s.merchant_id} data-testid={`stop-${s.merchant_id}`}>
                      <i className="stop-seq">{s.seq}</i>
                      <span className="thumb" style={shopThumb(s.merchant_id)} aria-hidden="true" />
                      <div className="stop-name">
                        <b>{s.name}</b>
                        <span>{s.category}</span>
                      </div>
                      <div className="stop-budget">
                        광고 예산
                        <b>{won(s.vault_balance)}</b>
                      </div>
                    </li>
                  ))}
                </ol>
                {shown.length === 0 && <p className="fine">지금 추천할 가게가 없어요.</p>}

                {hidden.length > 0 && (
                  <div className="stops-off" data-testid="hidden-list">
                    <h3>추천에서 잠시 빠진 가게</h3>
                    <p>광고 예산이 {num(min)}원보다 적게 남았어요. 가게가 다시 채우면 돌아와요.</p>
                    <ol className="stops">
                      {hidden.map((s) => (
                        <li className="stop is-off" key={s.merchant_id} data-testid={`hidden-${s.merchant_id}`}>
                          <i className="stop-seq">{s.seq}</i>
                          <div className="stop-name">
                            <b>{s.name}</b>
                          </div>
                          <div className="stop-budget">
                            광고 예산
                            <b>{won(s.vault_balance)}</b>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {wallet ? (
                  on ? (
                    <div className="course-on">
                      <div>
                        <span className="st ok">이 코스로 여행 중</span>
                        <p>코스 가게에서 결제하면 결제액의 2%가 포인트로 쌓여요. 가게 금고의 광고비에서 나갑니다.</p>
                      </div>
                      <button className="btn small quiet" disabled={busy} onClick={() => choose(null)} data-testid="course-toggle">
                        해제
                      </button>
                    </div>
                  ) : (
                    <button className="btn block" disabled={busy} onClick={() => choose(c.id)} data-testid="course-toggle">
                      이 코스로 여행하기
                    </button>
                  )
                ) : (
                  <p className="fine">지갑을 연결하면 이 코스를 고를 수 있어요.</p>
                )}
              </div>
            </section>
          );
        })}
        {err && <div className="banner bad">{err}</div>}

        <section className="panel" data-testid="wallet-summary">
          <h2 className="sec-title" style={{ marginBottom: 14 }}>
            내 지갑
          </h2>
          {!wallet && <p className="fine">지갑을 연결하면 결제 토큰과 쌓인 포인트가 보여요.</p>}
          {wallet && summary.data && (
            <>
              <div className="figs">
                <div className="fig">
                  <span className="fig-k">결제 토큰</span>
                  <b className="fig-v" data-testid="token-balance">
                    {won(summary.data.token_balance)}
                  </b>
                  <span className="fig-s">devnet 테스트 토큰 (1토큰 = 1원)</span>
                </div>
                <div className="fig">
                  <span className="fig-k">쌓인 포인트</span>
                  <b className="fig-v is-t" data-testid="points-balance">
                    {num(summary.data.points.balance)}P
                  </b>
                  <span className="fig-s">온체인 기록 {summary.data.points.earn_count}회</span>
                </div>
              </div>
              {summary.data.visits.length > 0 && (
                <ul className="rows" style={{ marginTop: 18 }}>
                  {summary.data.visits.map((v) => (
                    <li key={v.merchant_id}>
                      <span className="r-main">
                        <b>{v.name}</b>
                      </span>
                      <span className="r-side fine">방문 {v.paid_count}회</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="fine" style={{ marginTop: 12 }}>
                수수료용 devnet SOL {summary.data.sol_balance.toFixed(4)}
              </p>
            </>
          )}
        </section>

        <DemoTools demoKey={demoKey} setDemoKey={setDemoKey} demoChoices={demoChoices}>
          <div className="order-open">
            <input
              type="text"
              placeholder="QR 대신 주문 번호 (전체)"
              aria-label="주문 번호"
              value={orderInput}
              onChange={(e) => setOrderInput(e.target.value.trim())}
            />
            <Link className="btn small ghost" aria-disabled={!orderOk} href={orderOk ? `/tourist/pay/${orderInput}` : "#"}>
              결제 화면 열기
            </Link>
          </div>
        </DemoTools>
      </main>
    </>
  );
}
