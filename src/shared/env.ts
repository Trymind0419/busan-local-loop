// 환경변수·키·배치 파일 (onchain_program §8·§10). **서버·스크립트 전용** — 브라우저 코드에서 가져오지 않는다.
// 저장소 루트는 파일 위치가 아니라 REPO_ROOT 또는 cwd에서 위로 올라가며 찾은 .git(폴더 또는 파일)이다.
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair } from "@solana/web3.js";
import { MIN_RECOMMEND_BALANCE, ORDER_TTL_DEFAULT, ORDER_TTL_TEST } from "./constants";

export type Cluster = "localnet" | "devnet";

export const GENESIS_MAINNET = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
export const GENESIS_DEVNET = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export function findRepoRoot(start = process.cwd()): string {
  if (process.env.REPO_ROOT) return path.resolve(process.env.REPO_ROOT);
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, ".git"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("저장소 루트(.git)를 찾지 못했다");
    dir = parent;
  }
}

/** 저장소 루트 기준으로 경로를 푼다 (절대 경로는 그대로). */
export function resolveFromRoot(p: string, root = findRepoRoot()): string {
  return path.isAbsolute(p) ? p : path.join(root, p);
}

export interface EnvConfig {
  cluster: Cluster;
  rpcUrl: string;
  repoRoot: string;
  keysDir: string;
  platformKeypairPath: string;
  deploymentFile: string;
  sqlitePath: string;
  publicBaseUrl: string;
  minRecommendBalance: number;
  orderTtlDefault: number;
  orderTtlTest: number;
  demoMode: boolean;
  demoSkipPrecheck: boolean;
}

export function parseCluster(v: string | undefined): Cluster {
  const c = v ?? "localnet";
  if (c !== "localnet" && c !== "devnet") throw new Error(`알 수 없는 cluster: ${c}`);
  return c;
}

/** process.env만 읽는다 (.env 파일을 직접 파싱하지 않는다). overrides.cluster가 SOLANA_CLUSTER보다 우선. */
export function loadEnv(overrides: { cluster?: Cluster } = {}): EnvConfig {
  const e = process.env;
  const repoRoot = findRepoRoot();
  const cluster = overrides.cluster ?? parseCluster(e.SOLANA_CLUSTER);
  const rpcPort = e.RPC_PORT || "8899";
  const rpcUrl =
    // 클러스터를 인자로 바꿨는데 SOLANA_RPC_URL이 다른 클러스터용이면 혼동되므로, 인자가 env와 다르면 기본 RPC를 쓴다.
    overrides.cluster && overrides.cluster !== parseCluster(e.SOLANA_CLUSTER)
      ? defaultRpc(cluster, rpcPort)
      : e.SOLANA_RPC_URL || defaultRpc(cluster, rpcPort);
  const keysDir = resolveFromRoot(e.KEYS_DIR || ".keys", repoRoot);
  return {
    cluster,
    rpcUrl,
    repoRoot,
    keysDir,
    platformKeypairPath: e.PLATFORM_KEYPAIR_PATH
      ? resolveFromRoot(e.PLATFORM_KEYPAIR_PATH, repoRoot)
      : path.join(keysDir, "platform.json"),
    deploymentFile: e.DEPLOYMENT_FILE
      ? resolveFromRoot(e.DEPLOYMENT_FILE, repoRoot)
      : path.join(repoRoot, "src", "shared", "deployments", `${cluster}.json`),
    sqlitePath: resolveFromRoot(e.SQLITE_PATH || "data/demo.sqlite", repoRoot),
    publicBaseUrl: e.PUBLIC_BASE_URL || `http://localhost:${e.APP_PORT || "9100"}`,
    minRecommendBalance: Number(e.MIN_RECOMMEND_BALANCE || MIN_RECOMMEND_BALANCE),
    orderTtlDefault: Number(e.ORDER_TTL_DEFAULT || ORDER_TTL_DEFAULT),
    orderTtlTest: Number(e.ORDER_TTL_TEST || ORDER_TTL_TEST),
    demoMode: (e.DEMO_MODE ?? "true") === "true",
    demoSkipPrecheck: (e.DEMO_SKIP_PRECHECK ?? "false") === "true",
  };
}

function defaultRpc(cluster: Cluster, rpcPort: string): string {
  // 공용 RPC(api.devnet.solana.com)는 이 PC에 429를 돌려준다 → .env의 DEVNET_RPC_URL(Helius 등)을 우선한다. 키가 든 URL이라 출력·커밋 금지
  return cluster === "devnet"
    ? process.env.DEVNET_RPC_URL || "https://api.devnet.solana.com"
    : `http://127.0.0.1:${rpcPort}`;
}

// ───────────── 키 ─────────────

export function loadKeypairFile(file: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

export function keypairPath(env: EnvConfig, name: string): string {
  return name === "platform" ? env.platformKeypairPath : path.join(env.keysDir, `${name}.json`);
}

export function loadKey(env: EnvConfig, name: string): Keypair {
  return loadKeypairFile(keypairPath(env, name));
}

export function saveKeypair(file: string, kp: Keypair): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
}

// ───────────── 클러스터 안전장치 (§8.0) ─────────────

/** mainnet이면 즉시 예외, devnet 지정인데 devnet이 아니어도 예외. 종료 코드 4로 매핑한다. */
export class WrongClusterError extends Error {}

export async function assertCluster(connection: Connection, cluster: Cluster): Promise<void> {
  const genesis = await connection.getGenesisHash();
  if (genesis === GENESIS_MAINNET) throw new WrongClusterError("mainnet-beta에는 쓰지 않는다 (genesis hash 일치)");
  if (cluster === "devnet" && genesis !== GENESIS_DEVNET) {
    throw new WrongClusterError(`--cluster devnet인데 RPC의 genesis hash가 devnet이 아니다 (${genesis})`);
  }
}

/** 로그용: RPC 주소에서 경로·쿼리(API 키가 들어간다)를 뺀 호스트만 돌려준다. */
export function redactRpc(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "(RPC 주소 형식 오류)";
  }
}

export function explorerTxUrl(sig: string, env: Pick<EnvConfig, "cluster" | "rpcUrl">): string {
  return env.cluster === "devnet"
    ? `https://explorer.solana.com/tx/${sig}?cluster=devnet`
    : `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent(env.rpcUrl)}`;
}

export function explorerAddressUrl(addr: string, env: Pick<EnvConfig, "cluster" | "rpcUrl">): string {
  return env.cluster === "devnet"
    ? `https://explorer.solana.com/address/${addr}?cluster=devnet`
    : `https://explorer.solana.com/address/${addr}?cluster=custom&customUrl=${encodeURIComponent(env.rpcUrl)}`;
}

// ───────────── 배치 파일 (§10.3) ─────────────

export interface Deployment {
  cluster: Cluster;
  program_id?: string;
  token_program: string;
  payment_mint?: string;
  config?: string;
  point_reserve_token?: string;
  platform?: { wallet: string; token_account: string };
  creators: { id: string; key: string; wallet: string; escrow?: string; escrow_token?: string }[];
  merchants: {
    id: string;
    key: string;
    wallet: string;
    receive_token_account: string;
    vault?: string;
    vault_token?: string;
  }[];
  tourists: { id: string; key: string; wallet: string; token_account: string }[];
  cast_epoch: number;
  platform_baseline: number;
  seeded_at?: number;
  updated_at?: number;
}

export function readDeployment(env: Pick<EnvConfig, "deploymentFile">): Deployment | null {
  if (!fs.existsSync(env.deploymentFile)) return null;
  return JSON.parse(fs.readFileSync(env.deploymentFile, "utf8")) as Deployment;
}

export function writeDeployment(env: Pick<EnvConfig, "deploymentFile">, d: Deployment): void {
  fs.mkdirSync(path.dirname(env.deploymentFile), { recursive: true });
  fs.writeFileSync(env.deploymentFile, JSON.stringify(d, null, 2) + "\n");
}
