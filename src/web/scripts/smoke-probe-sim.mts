// "결제 시도 (거절 확인용)" 경로 점검: 서버가 만든 거래를 화면 코드(lib/client/chain.ts의 simulateUnsigned)로
// /api/rpc 중계를 거쳐 시뮬레이션만 한다. 서명·전송은 하지 않는다 (solana_pay §6).
// 서버는 DEMO_SKIP_PRECHECK=true로 켠다. 관광객 지갑에 결제 토큰이 있어야 한다 (기본 tourist_2).
// 사용 (src/web에서): node --import tsx scripts/smoke-probe-sim.mts "$PWD" [base] [관광객 키] [이미 결제된 주문 번호]
import { pathToFileURL } from "node:url";

const webDir = process.argv[2] ?? process.cwd();
const base = process.argv[3] ?? "http://127.0.0.1:9120";
(globalThis as any).window = { location: { origin: base } };

// 중계로 나가는 RPC 메서드를 기록한다 (sendTransaction이 없어야 한다).
const methods: string[] = [];
const origFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url ?? String(input);
  if (url.includes("/api/rpc") && typeof init?.body === "string") {
    try {
      const b = JSON.parse(init.body);
      for (const x of Array.isArray(b) ? b : [b]) methods.push(x.method);
    } catch {}
  }
  if (url.includes("/api/demo/sign")) methods.push("DEMO_SIGN");
  return origFetch(input, init);
}) as typeof fetch;

const chain = await import(pathToFileURL(`${webDir}/src/lib/client/chain.ts`).href);

async function j(path: string, init?: RequestInit) {
  const r = await origFetch(base + path, { ...init, headers: { "content-type": "application/json" } });
  const body = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body)}`);
  return body;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const wallets = (await j("/api/demo/wallets")).wallets as { key: string; wallet: string }[];
const tourist = wallets.find((w) => w.key === (process.argv[4] ?? "tourist_2"))!.wallet;
const results: [string, boolean, string][] = [];

// 1) 예산이 충분한 주문 — 프로그램이 받아들인다 → "ok" (화면은 결제하지 않고 정상 결제 버튼으로 돌려보낸다)
const o1 = (await j("/api/orders", { method: "POST", body: JSON.stringify({ merchant_id: "merchant-b", amount: 1000 }) })).order;
const p1 = await j(`/api/pay/${o1.order_id}`, { method: "POST", body: JSON.stringify({ account: tourist }) });
const s1 = await chain.simulateUnsigned(p1.transaction, p1.order_record);
results.push(["예산 충분 → 시뮬레이션 통과(ok)", s1 === "ok", `${JSON.stringify(s1)} · 조건: ${p1.message}`]);

// 2) 만료 주문(ttl 3초) — 사전 검사 건너뜀 모드에서 서버가 조립 → 시뮬레이션이 6001로 거절
const o2 = (await j("/api/orders", { method: "POST", body: JSON.stringify({ merchant_id: "merchant-b", amount: 1000, ttl_seconds: 3 }) })).order;
await sleep(6000);
try {
  const p2 = await j(`/api/pay/${o2.order_id}`, { method: "POST", body: JSON.stringify({ account: tourist }) });
  const s2 = await chain.simulateUnsigned(p2.transaction, p2.order_record);
  results.push(["만료 주문 → 프로그램 거절 6001", s2 !== "ok" && s2.code === 6001 && s2.kind === "expired", JSON.stringify(s2 === "ok" ? s2 : { kind: s2.kind, code: s2.code, text: s2.text })]);
} catch (e) {
  results.push(["만료 주문 → 프로그램 거절 6001", false, String((e as Error).message).slice(0, 200)]);
}

// 2b) 이미 결제된 주문(인자 5번째) — 시뮬레이션이 order_record already in use로 거절
const paidId = process.argv[5];
if (paidId) {
  try {
    const p3 = await j(`/api/pay/${paidId}`, { method: "POST", body: JSON.stringify({ account: tourist }) });
    const s3 = await chain.simulateUnsigned(p3.transaction, p3.order_record);
    results.push(["결제된 주문 → already in use 거절", s3 !== "ok" && s3.kind === "already_paid", JSON.stringify(s3 === "ok" ? s3 : { kind: s3.kind, code: s3.code, text: s3.text, log: s3.logLine })]);
  } catch (e) {
    results.push(["결제된 주문 → already in use 거절", false, String((e as Error).message).slice(0, 200)]);
  }
}

// 3) 보낸 것이 없는지: 중계로 나간 메서드, 첫 주문이 아직 pending인지
await sleep(3000);
const after = (await j(`/api/orders/${o1.order_id}`)).order;
results.push(["중계 메서드는 simulateTransaction만", methods.length > 0 && methods.every((m) => m === "simulateTransaction"), methods.join(",")]);
results.push(["첫 주문은 결제되지 않음(pending)", after.status === "pending", after.status]);

for (const [name, ok, detail] of results) console.log(`${ok ? "OK  " : "FAIL"} ${name} — ${detail}`);
process.exit(results.every((r) => r[1]) ? 0 : 1);
