// 광고비 배분 막대 — 홈페이지 ④·휴대폰 영수증과 실제 스플릿 영수증이 같이 쓰는 부품.
// 칸 너비는 금액 비율 그대로 (보통 40 : 20 : 40 = 로고의 세 띠). 색은 역할색 토큰 (--split-*).
import { num } from "@/lib/client/util";

export interface SplitBarItem {
  role: "creator" | "points" | "platform";
  label: string;
  amount: number;
  mine?: boolean;
}

export function SplitBar({ items, animate = false, className = "" }: { items: SplitBarItem[]; animate?: boolean; className?: string }) {
  const cols = items.map((i) => `${Math.max(i.amount, 0) || 0.0001}fr`).join(" ");
  return (
    <div className={`sbar ${animate ? "is-anim" : ""} ${className}`.trim()}>
      <div className="sbar-track" style={{ gridTemplateColumns: cols }} aria-hidden="true">
        {items.map((i) => (
          <i key={i.role} className={`is-${i.role}`} />
        ))}
      </div>
      <div className="sbar-legend" style={{ gridTemplateColumns: cols }}>
        {items.map((i) => (
          <div key={i.role} className={`is-${i.role}${i.mine ? " is-mine" : ""}`}>
            <span>{i.label}</span>
            <b>{num(i.amount)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
