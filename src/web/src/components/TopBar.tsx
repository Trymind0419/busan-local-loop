"use client";
// 공통 헤더 — 로고(홈페이지로), 코스 이름, 가게·관광객·제작자, 체인. 화면 위에 붙어 있는다.
import Link from "next/link";
import { useAppConfig } from "./Providers";

const LINKS = [
  { href: "/merchant", label: "가게" },
  { href: "/tourist", label: "관광객" },
  { href: "/creator", label: "제작자" },
];

export function TopBar({ active }: { active?: "merchant" | "tourist" | "creator" }) {
  const { config, configError } = useAppConfig();
  return (
    <>
      <header className="hdr">
        <div className="hdr-in">
          <Link href="/" className="hdr-logo" aria-label="참여형 경제 소개 홈페이지">
            <img src="/brand/logo-horizontal.svg" alt="참여형 경제" width={107} height={26} />
          </Link>
          <span className="hdr-ctx">광안리 로컬 오션뷰 코스</span>
          <nav className="hdr-nav" aria-label="시연 화면">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={active && l.href === `/${active}` ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
          </nav>
          <span className="hdr-net">
            <i aria-hidden="true" />
            {config ? (config.cluster === "devnet" ? "솔라나 devnet" : "로컬 체인") : "연결 중"}
          </span>
        </div>
      </header>
      {configError && <div className="banner bad page-alert">서버 설정을 읽지 못했습니다: {configError}</div>}
    </>
  );
}
