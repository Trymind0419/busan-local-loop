import Link from "next/link";
import { TopBar } from "@/components/TopBar";

export default function Home() {
  return (
    <main className="page">
      <TopBar />
      <section className="hero">
        <h1>코스를 따라 결제하면, 광고비가 한 거래로 나뉩니다</h1>
        <p>
          관광객이 「광안리 로컬 오션뷰 코스」의 가게에서 결제하면 가게는 결제액 전액을 받고, 가게 금고의 광고비(결제액의 10%)가
          코스 제작자 40% · 관광객 포인트 20% · 플랫폼 40%로 같은 거래 안에서 나뉩니다.
        </p>
      </section>
      <div className="grid three" style={{ marginTop: 14 }}>
        <Link href="/merchant" className="card role-card">
          <h2>가게 (PC)</h2>
          <span className="muted">금고 예치·인출, 주문 QR, 스플릿 영수증, 신규/재방문 성과</span>
        </Link>
        <Link href="/tourist" className="card role-card">
          <h2>관광객 (휴대폰)</h2>
          <span className="muted">코스 선택, 추천 가게(금고 3,000원 이상), 내 포인트</span>
        </Link>
        <Link href="/creator" className="card role-card">
          <h2>코스 제작자</h2>
          <span className="muted">코스 결제 건수와 온체인 예정 수익</span>
        </Link>
      </div>
    </main>
  );
}
