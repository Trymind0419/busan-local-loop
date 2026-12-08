"use client";
// 관광객 화면 (/tourist) — 코스 목록·선택, 추천 가게(금고 ≥ 3,000), 내 지갑 요약 (features §4.2, reads §1·§2·§5).
import Link from "next/link";
import { useEffect, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { WalletBar } from "@/components/WalletBar";
import { useSigner } from "@/components/Providers";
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

  return (
    <main className="page narrow">
      <TopBar active="tourist" />
      <div className="card" style={{ marginBottom: 12 }}>
        <WalletBar
          signer={signer}
          demoKey={demoKey}
          setDemoKey={setDemoKey}
          demoChoices={demoChoices}
          hint="코스를 고를 때와 결제할 때 같은 지갑을 써야 보상이 붙습니다"
        />
      </div>

      {courses.data?.courses.map((c) => {
        const on = selected === c.id;
        const shown = c.stops.filter((s) => s.recommended);
        const hidden = c.stops.filter((s) => !s.recommended);
        return (
          <section className="card stack" key={c.id} data-testid="course-card">
            <div className="spread">
              <div>
                <h2>{c.title}</h2>
                <div className="muted small">
                  {c.description} · 제작자 {c.creator.display_name}
                </div>
              </div>
              {wallet ? (
                <button
                  className={`btn ${on ? "" : "ghost"}`}
                  disabled={busy}
                  onClick={() => choose(on ? null : c.id)}
                  data-testid="course-toggle"
                >
                  {on ? "✔ 이 코스로 여행 중" : "이 코스 선택"}
                </button>
              ) : (
                <span className="badge">지갑 연결 후 선택</span>
              )}
            </div>
            {on && <div className="banner ok small">코스 가게에서 결제하면 결제액의 2%가 포인트로 적립됩니다 (가게 금고 광고비에서).</div>}
            <h3>추천 가게 <span className="muted small">(광고 예산 {num(min)}원 이상인 가게만)</span></h3>
            <div className="stack" data-testid="recommended-list">
              {shown.map((s) => (
                <div className="stop" key={s.merchant_id} data-testid={`stop-${s.merchant_id}`}>
                  <div className="row">
                    <span className="seq">{s.seq}</span>
                    <div>
                      <b>{s.name}</b>
                      <div className="muted small">{s.category}</div>
                    </div>
                  </div>
                  <div className="stack" style={{ alignItems: "flex-end", gap: 2 }}>
                    <span className="badge on">추천</span>
                    <span className="muted small">광고 예산 {won(s.vault_balance)}</span>
                  </div>
                </div>
              ))}
              {shown.length === 0 && <div className="muted">지금 추천할 가게가 없습니다.</div>}
            </div>
            {hidden.length > 0 && (
              <div className="stack" data-testid="hidden-list">
                <div className="muted small">예산이 부족해 추천에서 빠진 코스 가게</div>
                {hidden.map((s) => (
                  <div className="stop hidden-stop" key={s.merchant_id} data-testid={`hidden-${s.merchant_id}`}>
                    <div className="row">
                      <span className="seq">{s.seq}</span>
                      <b>{s.name}</b>
                    </div>
                    <span className="muted small">광고 예산 {won(s.vault_balance)} (&lt; {num(min)})</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {err && <div className="banner bad" style={{ marginTop: 10 }}>{err}</div>}

      <section className="card stack" style={{ marginTop: 12 }} data-testid="wallet-summary">
        <h2>내 지갑</h2>
        {!wallet && <div className="muted">지갑을 연결하면 결제 토큰과 적립 포인트가 보입니다.</div>}
        {wallet && summary.data && (
          <>
            <div className="stats">
              <div className="stat">
                <div className="v" data-testid="token-balance">{won(summary.data.token_balance)}</div>
                <div className="k">결제 토큰 (1토큰 = 1원)</div>
              </div>
              <div className="stat hl">
                <div className="v" data-testid="points-balance">{num(summary.data.points.balance)}P</div>
                <div className="k">온체인 적립 포인트 ({summary.data.points.earn_count}회)</div>
              </div>
            </div>
            <div className="muted small">수수료용 devnet SOL {summary.data.sol_balance.toFixed(4)}</div>
            {summary.data.visits.map((v) => (
              <div className="list-item" key={v.merchant_id}>
                <span>{v.name}</span>
                <span className={`badge ${v.paid_count === 1 ? "new" : "repeat"}`}>방문 {v.paid_count}회</span>
              </div>
            ))}
          </>
        )}
      </section>

      <section className="card stack" style={{ marginTop: 12 }}>
        <h3>QR 대신 주문 번호로 열기</h3>
        <div className="row">
          <input type="text" placeholder="주문 번호 (전체)" value={orderInput} onChange={(e) => setOrderInput(e.target.value.trim())} />
          <Link className={`btn ghost ${/^\d+$/.test(orderInput) ? "" : "disabled"}`} href={/^\d+$/.test(orderInput) ? `/tourist/pay/${orderInput}` : "#"}>
            결제 화면
          </Link>
        </div>
      </section>
    </main>
  );
}
