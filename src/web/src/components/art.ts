// 시연 화면의 그림 (public/art/, Antigravity 3e). 파일이 아직 없어도 깨지지 않게 그라데이션을 아래에 깐다.
import type { CSSProperties } from "react";

const SHOP_ART: Record<string, { img: string; fallback: string }> = {
  "merchant-a": { img: "/art/store-a.webp", fallback: "linear-gradient(140deg, #2E73D0, #174E9E)" },
  "merchant-b": { img: "/art/store-b.webp", fallback: "linear-gradient(140deg, #F08A64, #D9643F)" },
};

export function shopThumb(merchantId: string): CSSProperties {
  const a = SHOP_ART[merchantId];
  if (!a) return { backgroundImage: "linear-gradient(140deg, #45607F, #0E2440)" };
  return { backgroundImage: `url(${a.img}), ${a.fallback}` };
}

/** 코스 머리 그림: 아래쪽을 어둡게 덮어 흰 글자를 읽히게 한다. */
export const COURSE_HERO: CSSProperties = {
  backgroundImage:
    "linear-gradient(180deg, rgba(4, 11, 24, 0.05) 0%, rgba(4, 11, 24, 0.72) 100%), url(/art/hero-course-mobile.webp), linear-gradient(160deg, #1559B8 0%, #0E2440 70%)",
};

/** 짧은 시각 "12월 8일 14:03" */
export function shortTime(sec: number | null | undefined): string {
  if (!sec) return "—";
  const d = new Date(sec * 1000);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 방문 회차 표시: 1 → "첫 방문", n → "n번째 방문" */
export const visitLabel = (seq: number) => (seq === 1 ? "첫 방문" : `${seq}번째 방문`);
