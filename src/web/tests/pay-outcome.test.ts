// 4c 검수 🔴 두 건의 회귀 테스트 (Codex 검수 2026-12-08, Trymind0419/codex-review-claude-brand).
// 🔴1 늦게 확정된 결제의 귀속 (lib/client/payOutcome.ts, PayView.tsx의 mine)
// 🔴2 RPC 중계·데모 서명 API의 연결 실패를 체인 거절과 구분 (lib/client/chain.ts, lib/payBlock.ts)
// 실행: cd src/web && bun run test   (네트워크에 연결하지 않는다 — fetch를 바꿔 끼운다)
import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { addSent, isMyReceipt, type SentTx } from "@/lib/client/payOutcome";
import { payBlockCopy, txFailureCopy } from "@/lib/payBlock";
import { api, HttpError, SERVER_UNREACHABLE, UNREACHABLE_MESSAGE } from "@/lib/client/util";

// web3.js는 처음 불러올 때 globalThis.fetch를 붙잡는다. 그래서 web3.js·chain.ts를 부르기 전에 바꿔 끼울 수 있는 fetch를 먼저 둔다.
const realFetch = globalThis.fetch;
let fetchImpl: (url: string, init?: RequestInit) => Promise<Response> = () => Promise.reject(new Error("fetch 미설정"));
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => fetchImpl(String(input), init)) as typeof fetch;
(globalThis as unknown as { window: unknown }).window = { location: { origin: "http://127.0.0.1:9110" } };
afterEach(() => {
  fetchImpl = () => Promise.reject(new Error("fetch 미설정"));
});

const { Keypair, SystemProgram, Transaction, PublicKey } = await import("@solana/web3.js");
const chain = await import("@/lib/client/chain");

const CLOUDFLARE_502 =
  '<!doctype html><html lang="en-US"><head><title>Bad gateway | example.trycloudflare.com | Cloudflare</title></head><body>FAKE_GATEWAY_BODY Error code 502</body></html>';

const html502 = () => new Response(CLOUDFLARE_502, { status: 502, statusText: "Bad Gateway", headers: { "content-type": "text/html" } });
/** JSON-RPC 응답 (요청 id를 그대로 돌려준다). */
const rpcReply = (init: RequestInit | undefined, body: Record<string, unknown>) => {
  const id = (JSON.parse(String(init?.body ?? "{}")) as { id?: unknown }).id ?? null;
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, ...body }), { status: 200, headers: { "content-type": "application/json" } });
};

function sampleTx() {
  const payer = Keypair.generate();
  const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: Keypair.generate().publicKey.toBase58() }).add(
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }),
  );
  return { payer, tx };
}
const unsignedB64 = (tx: InstanceType<typeof Transaction>) =>
  Buffer.from(tx.serialize({ requireAllSignatures: false, verifySignatures: false })).toString("base64");

async function rejection(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  assert.fail("오류가 나야 한다");
}

// ───────────── 🔴1 결제 귀속 ─────────────

const A = "5sigAAAA";
const B = "5sigBBBB";
const ME = "TouristWallet111";
const OTHER = "OtherWallet22222";

test("🔴1 확인 시간이 지난 뒤 같은 서명의 영수증이 오면 결제 완료 (뒤이은 거절보다 성공이 우선)", () => {
  const sent: SentTx[] = [{ sig: A, wallet: ME }];
  assert.equal(isMyReceipt({ tx_signature: A, tourist: ME }, sent), true);
  // 시간 초과 뒤 다시 시도해 두 번째 거래가 "이미 결제됨"으로 막혀도, 첫 거래 서명의 영수증이면 이 화면의 결제다
  const twoTries = addSent(sent, "5sigSECOND", ME);
  assert.equal(isMyReceipt({ tx_signature: A, tourist: ME }, twoTries), true);
});

test("🔴1 이 화면에서 보낸 적이 없는 주문을 다시 열면 같은 지갑이어도 기존 영수증", () => {
  assert.equal(isMyReceipt({ tx_signature: A, tourist: ME }, []), false);
  assert.equal(isMyReceipt({ tx_signature: null, tourist: ME }, []), false);
});

test("🔴1 영수증 서명이 비어 있으면 보낸 기록이 있는 같은 지갑만 임시로 내 결제, 서명이 채워지면 다시 대조", () => {
  const sent: SentTx[] = [{ sig: A, wallet: ME }];
  assert.equal(isMyReceipt({ tx_signature: null, tourist: ME }, sent), true);
  assert.equal(isMyReceipt({ tx_signature: null, tourist: OTHER }, sent), false);
  // 서명이 채워졌는데 다른 거래(다른 기기·QR 결제)면 기존 영수증으로 바뀐다
  assert.equal(isMyReceipt({ tx_signature: B, tourist: ME }, sent), false);
  assert.equal(isMyReceipt(null, sent), false);
});

test("🔴1 보낸 거래 기록은 같은 서명을 한 번만 담는다", () => {
  const one = addSent([], A, ME);
  assert.equal(addSent(one, A, ME), one);
  assert.equal(addSent(one, B, ME).length, 2);
});

test("🔴1 보내기 전에 아는 거래 서명(txSignature)은 web3.js의 base58과 같다", () => {
  // 32바이트(주소)로 web3.js 표기와 맞춰 본다. 앞자리 0 바이트도 포함.
  for (const lead of [0, 1, 3]) {
    const bytes = new Uint8Array(32);
    for (let i = lead; i < 32; i++) bytes[i] = (i * 37 + 11) & 0xff;
    assert.equal(chain.base58(bytes), new PublicKey(bytes).toBase58());
  }
  const { payer, tx } = sampleTx();
  assert.equal(chain.txSignature(tx), null, "서명 전에는 없음");
  tx.sign(payer);
  const sig = chain.txSignature(tx);
  assert.ok(sig && /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(sig));
});

// ───────────── 🔴2 연결 실패 ─────────────

test("🔴2 RPC 중계가 HTML 502를 돌려주면 시뮬레이션은 연결 실패(unreachable) — 원문을 보이지 않는다", async () => {
  fetchImpl = async () => html502();
  const { tx } = sampleTx();
  const e = await rejection(chain.simulateUnsigned(unsignedB64(tx)));
  assert.ok(chain.isTxFailure(e), `TxFailure가 아님: ${String(e)}`);
  assert.equal(e.kind, "unreachable");
  assert.equal(e.text, UNREACHABLE_MESSAGE);
  assert.equal(e.code, null);
  assert.ok(!JSON.stringify(e).includes("<") && !JSON.stringify(e).includes("FAKE_GATEWAY_BODY"));
});

test("🔴2 RPC 중계가 HTML 502를 돌려주면 결제 전송도 연결 실패 — 팝업은 연결 문구, '프로그램이 거절'이 아니다", async () => {
  fetchImpl = async () => html502();
  const { payer, tx } = sampleTx();
  tx.sign(payer);
  const e = await rejection(chain.sendSigned(tx));
  assert.ok(chain.isTxFailure(e));
  assert.equal(e.kind, "unreachable");
  const c = txFailureCopy(e);
  assert.ok(c);
  assert.equal(c.code, SERVER_UNREACHABLE);
  assert.notEqual(c.title, "프로그램이 이 거래를 거절했습니다");
  assert.ok(!`${c.title}${c.facts}${c.action}`.includes("<"));
});

test("🔴2 중계 자체의 502 JSON(upstream 실패)·429·fetch 끊김도 연결 실패", async () => {
  const relay502 = JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "RPC 오류 (HTTP 500). 잠시 후 다시 시도해 주세요" } });
  const cases: Array<[string, () => Promise<Response>]> = [
    ["502 JSON", async () => new Response(relay502, { status: 502, statusText: "Bad Gateway" })],
    ["429", async () => new Response(relay502, { status: 429, statusText: "Too Many Requests" })],
    ["fetch 끊김", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ];
  for (const [name, impl] of cases) {
    fetchImpl = impl;
    const { payer, tx } = sampleTx();
    tx.sign(payer);
    const e = await rejection(chain.sendSigned(tx));
    assert.ok(chain.isTxFailure(e), name);
    assert.equal(e.kind, "unreachable", name);
    assert.equal(e.text, UNREACHABLE_MESSAGE, name);
  }
});

test("🔴2 회귀: 시뮬레이션의 실제 프로그램 거절(6002)은 그대로 예산 부족", async () => {
  fetchImpl = async (_url, init) =>
    rpcReply(init, {
      result: {
        context: { slot: 1 },
        value: {
          err: { InstructionError: [0, { Custom: 6002 }] },
          logs: ["Program log: AnchorError occurred. Error Code: InsufficientVaultBalance. Error Number: 6002. Error Message: vault."],
          accounts: null,
          unitsConsumed: 0,
          returnData: null,
        },
      },
    });
  const { tx } = sampleTx();
  const r = await chain.simulateUnsigned(unsignedB64(tx));
  assert.notEqual(r, "ok");
  assert.ok(chain.isTxFailure(r));
  assert.equal(r.kind, "budget");
  assert.equal(r.code, 6002);
  assert.equal(txFailureCopy(r), null, "예산 부족은 팝업 없이 '보상 없이 결제' 재승인으로");
});

test("🔴2 회귀: 전송 preflight의 프로그램 거절(6001)은 오류 번호와 함께 만료", async () => {
  fetchImpl = async (_url, init) =>
    rpcReply(init, {
      error: {
        code: -32002,
        message: "Transaction simulation failed: Error processing Instruction 0: custom program error: 0x1771",
        data: { err: { InstructionError: [0, { Custom: 6001 }] }, logs: ["Program log: AnchorError occurred. Error Code: OrderExpired. Error Number: 6001. Error Message: expired."] },
      },
    });
  const { payer, tx } = sampleTx();
  tx.sign(payer);
  const e = await rejection(chain.sendSigned(tx));
  assert.ok(chain.isTxFailure(e));
  assert.equal(e.kind, "expired");
  assert.equal(e.code, 6001);
  assert.equal(txFailureCopy(e)?.code, "ORDER_EXPIRED");
});

test("🔴2 회귀: 프로그램 오류 번호 6000~6009는 연결 실패로 바뀌지 않고 번호를 그대로 보인다", () => {
  for (let n = 6000; n <= 6009; n++) {
    const f = chain.describeFailure([`Program log: AnchorError occurred. Error Number: ${n}. Error Message: x.`], `{"InstructionError":[0,{"Custom":${n}}]}`);
    assert.equal(f.code, n, `${n}`);
    assert.notEqual(f.kind, "unreachable", `${n}`);
    const c = txFailureCopy(f);
    if (n === 6002) {
      assert.equal(c, null, "6002는 팝업 없이 '보상 없이 결제'");
      continue;
    }
    assert.ok(c, `${n}`);
    assert.notEqual(c.code, SERVER_UNREACHABLE, `${n}`);
    assert.ok(`${c.facts} ${c.code}`.includes(String(n)), `${n}: ${c.facts} ${c.code}`);
  }
});

test("🔴2 회귀: 지갑에서 직접 취소하면 팝업 없이 취소", () => {
  const f = chain.describeFailure([], "User rejected the request.");
  assert.equal(f.kind, "user_rejected");
  assert.equal(txFailureCopy(f), null);
});

test("🔴2 데모 서명 API(/api/demo/sign)가 HTML 502를 돌려주면 POST /api/pay와 같은 연결 팝업", async () => {
  fetchImpl = async () => html502();
  let e: unknown;
  try {
    await api("/api/demo/sign", { method: "POST", json: { key: "tourist-1", transaction: "AA==" } });
  } catch (err) {
    e = err;
  }
  assert.ok(e instanceof HttpError);
  assert.equal(e.code, SERVER_UNREACHABLE);
  // PayView가 서명 단계의 HttpError에 쓰는 것과 같은 호출
  const c = payBlockCopy(e.code, e.details, "tourist", e.message);
  assert.equal(c.code, SERVER_UNREACHABLE);
  assert.equal(c.title, "서버에 잠시 연결할 수 없습니다");
  assert.ok(!`${c.title}${c.facts}${c.action}`.includes("<"));
  // POST /api/pay의 같은 오류, RPC 전송의 연결 실패와 같은 문구
  assert.deepEqual(c, txFailureCopy({ kind: "unreachable", text: UNREACHABLE_MESSAGE, code: null }));
});

test("🔴2(재검수) 시뮬레이션의 RPC HTML 429·500·502도 연결 실패 — 전송과 같은 연결 팝업 문구", async () => {
  for (const [status, statusText] of [
    [429, "Too Many Requests"],
    [500, "Internal Server Error"],
    [502, "Bad Gateway"],
  ] as const) {
    fetchImpl = async () => new Response(CLOUDFLARE_502, { status, statusText, headers: { "content-type": "text/html" } });
    const { tx } = sampleTx();
    const e = await rejection(chain.simulateUnsigned(unsignedB64(tx)));
    assert.ok(chain.isTxFailure(e), `${status}`);
    assert.equal(e.kind, "unreachable", `${status}`);
    // PayView의 거절 확인(probe)은 이 TxFailure로 공통 연결 팝업을 연다
    assert.equal(txFailureCopy(e)?.code, SERVER_UNREACHABLE, `${status}`);
  }
});

test("🔴2(재검수) 데모 서명 API가 JSON 아닌 HTTP 429·500을 돌려줘도 같은 연결 팝업 (HTTP_429·HTTP_500 아님)", async () => {
  for (const status of [429, 500, 503]) {
    fetchImpl = async () => new Response(`<html><body>${status} FAKE_GATEWAY_BODY</body></html>`, { status, headers: { "content-type": "text/html" } });
    let e: unknown;
    try {
      await api("/api/demo/sign", { method: "POST", json: { key: "tourist-1", transaction: "AA==" } });
    } catch (err) {
      e = err;
    }
    assert.ok(e instanceof HttpError, `${status}`);
    assert.equal(e.code, SERVER_UNREACHABLE, `${status}`);
    const c = payBlockCopy(e.code, e.details, "tourist", e.message);
    assert.equal(c.code, SERVER_UNREACHABLE, `${status}`);
    assert.equal(c.title, "서버에 잠시 연결할 수 없습니다", `${status}`);
    assert.ok(!`${c.title}${c.facts}${c.action}`.includes("FAKE_GATEWAY_BODY"));
  }
  // 형식이 맞는 업무 오류는 그대로 (데모 서명 키 불일치 등 서버 JSON 500)
  fetchImpl = async () => new Response(JSON.stringify({ error: { code: "INTERNAL", message: "서명하지 못했습니다" } }), { status: 500 });
  await assert.rejects(api("/api/demo/sign", { method: "POST", json: {} }), (e: unknown) => e instanceof HttpError && e.code === "INTERNAL");
});

test("🔴2 회귀: POST /api/pay의 REWARD_UNAVAILABLE 문구는 그대로", () => {
  const c = payBlockCopy("REWARD_UNAVAILABLE", { vault_balance: 2000, required_ad_fee: 3000 }, "tourist");
  assert.equal(c.code, "REWARD_UNAVAILABLE");
  assert.match(c.action, /보상 없이 결제/);
});

after(() => {
  globalThis.fetch = realFetch;
});
