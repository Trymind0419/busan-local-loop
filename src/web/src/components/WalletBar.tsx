"use client";
// 지갑 줄(위)과 시연 도구(아래, 접힘). 데모 서명 선택은 촬영 PC에서만 쓰는 도구라 화면 아래로 뺀다.
import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import type { Signer } from "./Providers";
import type { DemoWallet } from "@/lib/types";
import { short } from "@/lib/client/util";

// 지갑 버튼은 브라우저에서만 그린다 (서버 렌더와 지갑 목록이 달라 생기는 경고를 피한다).
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
});

/** 지금 서명할 지갑과 연결 버튼. 데모 서명을 고르면 연결 버튼을 숨긴다. */
export function WalletBar(props: { signer: Signer | null; demoKey: string | null; hint?: string }) {
  const { signer, demoKey, hint } = props;
  const [hasInjected, setHasInjected] = useState(true);
  useEffect(() => {
    const w = window as unknown as { phantom?: { solana?: unknown }; solana?: unknown };
    setHasInjected(Boolean(w.phantom?.solana || w.solana));
  }, []);
  const phantomLink =
    typeof window !== "undefined"
      ? `https://phantom.com/ul/browse/${encodeURIComponent(window.location.href)}?ref=${encodeURIComponent(window.location.origin)}`
      : "#";

  return (
    <div className={`wallet ${signer ? "" : "is-none"}`} data-testid="wallet-bar">
      <span className="wallet-who">
        {signer ? (
          <>
            <b>{signer.label}</b>
            <code title={signer.address}>{short(signer.address)}</code>
          </>
        ) : (
          <span>{hint ?? "지갑이 연결되지 않았습니다"}</span>
        )}
      </span>
      {!demoKey && <WalletMultiButton />}
      {!signer && !hasInjected && (
        <a className="btn small ghost" href={phantomLink}>
          Phantom에서 열기
        </a>
      )}
    </div>
  );
}

/** 화면 맨 아래 "시연 도구" 줄 (접힘). 데모 서명 선택과 화면별 보조 도구를 담는다. */
export function DemoTools(props: {
  demoKey: string | null;
  setDemoKey: (k: string | null) => void;
  demoChoices: DemoWallet[];
  children?: ReactNode;
}) {
  const { demoKey, setDemoKey, demoChoices, children } = props;
  if (demoChoices.length === 0 && !children) return null;
  return (
    <details className="demo-tools" data-testid="demo-tools">
      <summary>시연 도구</summary>
      <div className="demo-tools-body">
        {demoChoices.length > 0 && (
          <label className="demo-pick">
            <span>데모 서명</span>
            <select value={demoKey ?? ""} onChange={(e) => setDemoKey(e.target.value || null)} data-testid="demo-signer">
              <option value="">사용 안 함 (지갑 연결)</option>
              {demoChoices.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label} ({short(d.wallet)})
                </option>
              ))}
            </select>
          </label>
        )}
        {children}
      </div>
    </details>
  );
}
