import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

// 소개 홈페이지 — 심사위원이 링크로 처음 보는 곳, 영상 앞부분(0:00~1:00)에 스크롤하며 녹화한다 (3c, 시안 B)
export const metadata: Metadata = {
  title: "참여형 경제 | 손님이 결제할 때만 광고비가 나갑니다",
};

export default function Home() {
  return <Landing />;
}
