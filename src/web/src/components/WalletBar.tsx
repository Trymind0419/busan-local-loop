"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Signer } from "./Providers";
import type { DemoWallet } from "@/lib/types";
import { short } from "@/lib/client/util";

// 지갑 버튼은 브라우저에서만 그린다 (서버 렌더와 지갑 목록이 달라 생기는 경고를 피한다).
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
});

export function WalletBar(props: {
  signer: Signer | null;
  demoKey: string | null;
  setDemoKey: (k: string | null) => void;
  demoChoices: DemoWallet[];
  hint?: string;
}) {
  const { signer, demoKey, setDemoKey, demoChoices, hint } = props;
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
    <div className="wallet-bar">
      <div className="wallet-bar-row">
        {!demoKey && <WalletMultiButton />}
        {demoChoices.length > 0 && (
          <label className="demo-pick">
            <span>데모 서명</span>
            <select value={demoKey ?? ""} onChange={(e) => setDemoKey(e.target.value || null)}>
              <option value="">사용 안 함 (지갑 연결)</option>
              {demoChoices.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label} · {short(d.wallet)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="wallet-bar-status">
        {signer ? (
          <>
            서명: <b>{signer.label}</b> <code title={signer.address}>{short(signer.address)}</code>
          </>
        ) : (
          <>지갑이 연결되지 않았습니다{hint ? ` — ${hint}` : ""}</>
        )}
        {!signer && !hasInjected && (
          <a className="btn small ghost" href={phantomLink}>
            Phantom에서 열기
          </a>
        )}
      </div>
    </div>
  );
}
