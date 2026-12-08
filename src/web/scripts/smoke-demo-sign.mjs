// 데모 서명 보조 스모크 (ADR-015 #2): 서버가 발급한 거래만 서명하는가. 서명만 하고 보내지 않는다 (devnet 상태 변화 없음).
// 사용: (bun run dev로 서버를 켠 뒤) node src/web/scripts/smoke-demo-sign.mjs src/web [http://127.0.0.1:<APP_PORT>]
// 가게 B에 2,000원 주문 1건을 만든다 (DB만). DEMO_MODE=true, 루프백 바인딩(run.sh 기본)이어야 한다.
import { createRequire } from "node:module";
import path from "node:path";
const [webDir, base = "http://127.0.0.1:9120"] = process.argv.slice(2);
const require = createRequire(path.join(webDir, "package.json"));
const { Transaction, Keypair } = require("@solana/web3.js");

const call = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const line = (name, r, expect) => console.log(`${r.status === expect ? "OK " : "NG "} ${name}: ${r.status} ${r.json?.error?.code ?? ""} ${r.json?.error?.message ?? ""}`.trim());

const wallets = (await call("GET", "/api/demo/wallets")).json.wallets;
const t2 = wallets.find((w) => w.key === "tourist_2");
const mb = wallets.find((w) => w.key === "merchant_b");

// 1. 관광객: 서버가 공동 서명한 pay → 서명 200
const o = await call("POST", "/api/orders", { merchant_id: "merchant-b", amount: 2000, ttl_seconds: 300 });
const orderId = o.json.order.order_id;
const pay = await call("POST", `/api/pay/${orderId}`, { account: t2.wallet });
console.log(`pay POST ${pay.status} on_course=${pay.json.on_course} expect_reward=${pay.json.expect_reward} msg="${pay.json.message}"`);
const s1 = await call("POST", "/api/demo/sign", { key: t2.key, transaction: pay.json.transaction });
line("관광객 서명 (서버 발급 pay)", s1, 200);
if (s1.status === 200) {
  const before = Transaction.from(Buffer.from(pay.json.transaction, "base64"));
  const after = Transaction.from(Buffer.from(s1.json.transaction, "base64"));
  const same = Buffer.compare(before.serializeMessage(), after.serializeMessage()) === 0;
  const sigs = after.signatures.map((s) => (s.signature && s.signature.some((b) => b !== 0) ? "채움" : "빈칸"));
  console.log(`    메시지 같음=${same} 서명자리=${sigs.join(",")}`);
}
// 2. 관광객: 메시지를 바꾼 거래(blockhash 교체) → 400
const altered = Transaction.from(Buffer.from(pay.json.transaction, "base64"));
altered.recentBlockhash = Keypair.generate().publicKey.toBase58();
const s2 = await call("POST", "/api/demo/sign", {
  key: t2.key,
  transaction: altered.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
});
line("관광객 서명 (발급 안 된 메시지)", s2, 400);
// 3. 다른 데모 관광객 키로 서명 요청 → 400 (fee payer 다름)
const s3 = await call("POST", "/api/demo/sign", { key: "tourist_1", transaction: pay.json.transaction });
line("다른 관광객 키", s3, 400);

// 4. 가게: 서버 발급 deposit → 200, 같은 거래 두 번째 → 400 (한 번 쓰면 지움)
const mt = await call("POST", "/api/merchants/merchant-b/tx", { action: "deposit", amount: 1, wallet: mb.wallet });
const s4 = await call("POST", "/api/demo/sign", { key: mb.key, transaction: mt.json.transaction });
line("가게 서명 (서버 발급 deposit)", s4, 200);
const s5 = await call("POST", "/api/demo/sign", { key: mb.key, transaction: mt.json.transaction });
line("가게 서명 같은 거래 재사용", s5, 400);
// 5. 가게: 다른 가게 키 → 400, 발급 안 된 withdraw → 400
const s6 = await call("POST", "/api/demo/sign", { key: "merchant_a", transaction: mt.json.transaction });
line("다른 가게 키", s6, 400);
const wt = await call("POST", "/api/merchants/merchant-b/tx", { action: "withdraw", amount: 1, wallet: mb.wallet });
const wAlt = Transaction.from(Buffer.from(wt.json.transaction, "base64"));
wAlt.recentBlockhash = Keypair.generate().publicKey.toBase58();
const s7 = await call("POST", "/api/demo/sign", {
  key: mb.key,
  transaction: wAlt.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
});
line("가게 서명 (발급 안 된 withdraw)", s7, 400);
// 6. 금액 경계
line("가게 거래 금액 2^53", await call("POST", "/api/merchants/merchant-b/tx", { action: "deposit", amount: 2 ** 53, wallet: mb.wallet }), 400);
line("가게 거래 다른 지갑", await call("POST", "/api/merchants/merchant-b/tx", { action: "deposit", amount: 1, wallet: t2.wallet }), 409);
console.log(`order_id=${orderId}`);
