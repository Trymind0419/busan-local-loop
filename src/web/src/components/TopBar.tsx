"use client";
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
      <header className="topbar">
        <Link href="/" className="brand">
          <img src="/icon.png" alt="" />
          <div>
            <b>참여형 경제</b>
            <br />
            <span>광안리 로컬 오션뷰 코스 · {config ? (config.cluster === "devnet" ? "솔라나 devnet" : "로컬 체인") : "…"}</span>
          </div>
        </Link>
        <nav className="nav">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={active && l.href === `/${active}` ? "on" : ""}>
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      {configError && <div className="banner bad">서버 설정을 읽지 못했습니다: {configError}</div>}
    </>
  );
}
