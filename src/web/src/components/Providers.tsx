"use client";
// 지갑 연결(Solana Wallet Adapter, Wallet Standard로 Phantom 자동 인식) + 공개 설정 + "누가 서명하나" 상태.
// 서명 주체는 두 가지다: 연결한 지갑(기본) 또는 데모 지갑 서명 보조(DEMO_MODE, reads §6).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { Transaction } from "@solana/web3.js";
import type { DemoWallet, PublicConfig } from "@/lib/types";
import { api, b64ToBytes, bytesToB64, sameBytes } from "@/lib/client/util";

interface AppState {
  config: PublicConfig | null;
  configError: string | null;
  demoWallets: DemoWallet[];
}

const AppCtx = createContext<AppState>({ config: null, configError: null, demoWallets: [] });

export function useAppConfig() {
  return useContext(AppCtx);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [demoWallets, setDemoWallets] = useState<DemoWallet[]>([]);
  const [endpoint, setEndpoint] = useState("http://localhost/api/rpc");

  useEffect(() => {
    setEndpoint(`${window.location.origin}/api/rpc`);
    api<PublicConfig>("/api/config")
      .then((c) => {
        setConfig(c);
        // 데모 서명 보조는 촬영 PC(localhost) 화면에서만 (ADR-015). 터널로 연 화면에는 데모 지갑을 띄우지 않는다.
        if (c.demo_sign) {
          api<{ wallets: DemoWallet[] }>("/api/demo/wallets")
            .then((r) => setDemoWallets(r.wallets))
            .catch(() => setDemoWallets([]));
        }
      })
      .catch((e: Error) => setConfigError(e.message));
  }, []);

  const value = useMemo(() => ({ config, configError, demoWallets }), [config, configError, demoWallets]);
  return (
    <AppCtx.Provider value={value}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={[]} autoConnect>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </AppCtx.Provider>
  );
}

// ───────────── 서명 주체 ─────────────

export interface Signer {
  address: string;
  source: "wallet" | "demo";
  label: string;
  demoKey?: string;
  /** 서명만 받는다 (거래를 고치지 않는다). 지갑이 메시지를 바꾸면 예외. */
  sign: (tx: Transaction) => Promise<Transaction>;
}

type PhantomProvider = { isPhantom?: boolean; signTransaction?: (tx: Transaction) => Promise<Transaction> };

const storageKey = (role: string) => `demo-signer:${role}`;

/** role별로 데모 지갑 선택을 기억한다 (탭 새로고침 뒤에도 유지). */
export function useSigner(role: "tourist" | "merchant") {
  const wallet = useWallet();
  const { demoWallets, config } = useAppConfig();
  const [demoKey, setDemoKeyState] = useState<string | null>(null);

  useEffect(() => {
    try {
      setDemoKeyState(localStorage.getItem(storageKey(role)));
    } catch {
      /* 저장소 없음 */
    }
  }, [role]);

  const setDemoKey = useCallback(
    (k: string | null) => {
      setDemoKeyState(k);
      try {
        if (k) localStorage.setItem(storageKey(role), k);
        else localStorage.removeItem(storageKey(role));
      } catch {
        /* 무시 */
      }
    },
    [role],
  );

  const demo = config?.demo_sign ? demoWallets.find((d) => d.key === demoKey && d.role === role) : undefined;

  const signer: Signer | null = useMemo(() => {
    if (demo) {
      return {
        address: demo.wallet,
        source: "demo",
        label: `${demo.label} (데모 서명)`,
        demoKey: demo.key,
        sign: async (tx: Transaction) => {
          const before = tx.serializeMessage();
          const r = await api<{ transaction: string }>("/api/demo/sign", {
            method: "POST",
            json: { key: demo.key, transaction: bytesToB64(tx.serialize({ requireAllSignatures: false, verifySignatures: false })) },
          });
          const signed = Transaction.from(b64ToBytes(r.transaction));
          if (!sameBytes(before, signed.serializeMessage())) throw new Error("WALLET_CHANGED");
          return signed;
        },
      };
    }
    if (wallet.connected && wallet.publicKey) {
      const adapterSign = wallet.signTransaction;
      return {
        address: wallet.publicKey.toBase58(),
        source: "wallet",
        label: wallet.wallet?.adapter.name ?? "지갑",
        sign: async (tx: Transaction) => {
          const before = tx.serializeMessage();
          let signed: Transaction;
          if (adapterSign) {
            signed = (await adapterSign(tx)) as Transaction;
          } else {
            // Wallet Adapter가 signTransaction을 내놓지 않으면 Phantom 주입 객체를 직접 부른다 (solana_pay §6).
            const ph = (window as unknown as { phantom?: { solana?: PhantomProvider } }).phantom?.solana;
            if (!ph?.signTransaction) throw new Error("이 지갑은 서명(signTransaction)을 지원하지 않습니다");
            signed = await ph.signTransaction(tx);
          }
          if (!sameBytes(before, signed.serializeMessage())) throw new Error("WALLET_CHANGED");
          return signed;
        },
      };
    }
    return null;
  }, [demo, wallet.connected, wallet.publicKey, wallet.signTransaction, wallet.wallet]);

  return {
    signer,
    demoKey: demo ? demoKey : null,
    setDemoKey,
    demoChoices: config?.demo_sign ? demoWallets.filter((d) => d.role === role) : [],
    walletConnected: wallet.connected,
  };
}
