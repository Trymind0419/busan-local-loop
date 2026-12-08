// /api/rpc의 simulateTransaction 중계 범위 (reads §0, Codex f66dc8a 확인 🔴) — 시연 스위치가 켜졌고
// 서버가 발급한 결제 거래일 때만 통과하고, 요청의 sigVerify·replaceRecentBlockhash 값은 버리고 서버 값(false)으로 보낸다.
// 실행: cd src/web && bun run test   (RPC에 연결하지 않는다)
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { checkSimulate, sha256Hex, SIM_FORCED_CONFIG, wireMessageBytes } from "@/lib/server/rpcGuard";

const BLOCKHASH = "11111111111111111111111111111111";

/** 서명 칸 2개(관광객 빈칸 + 플랫폼)인 거래 — POST /api/pay가 돌려주는 모양과 같다. */
function issuedTx() {
  const tourist = Keypair.generate();
  const platform = Keypair.generate();
  const tx = new Transaction({ feePayer: tourist.publicKey, recentBlockhash: BLOCKHASH }).add(
    SystemProgram.transfer({ fromPubkey: tourist.publicKey, toPubkey: platform.publicKey, lamports: 1 }),
    SystemProgram.transfer({ fromPubkey: platform.publicKey, toPubkey: tourist.publicKey, lamports: 1 }),
  );
  tx.partialSign(platform);
  const sha = sha256Hex(tx.serializeMessage()); // pay.ts가 order_attestations에 남기는 값과 같은 계산
  const b64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
  return { tx, sha, b64 };
}

const issued = issuedTx();
const onlyIssued = (sha: string) => sha === issued.sha;
const on = { enabled: true, isIssued: onlyIssued };

test("직렬화된 거래에서 꺼낸 메시지 해시 = pay.ts의 serializeMessage 해시 (서명 칸과 무관)", () => {
  const bytes = Buffer.from(issued.b64, "base64");
  const msg = wireMessageBytes(bytes);
  assert.ok(msg);
  assert.equal(sha256Hex(msg), issued.sha);
  bytes[1] ^= 0xff; // 첫 서명 칸을 바꿔도 메시지 해시는 같다
  assert.equal(sha256Hex(wireMessageBytes(bytes)!), issued.sha);
});

test("발급 거래 + 요청이 sigVerify·replaceRecentBlockhash를 true로 보내도 upstream 설정은 false로 덮어쓴다", () => {
  const r = checkSimulate([issued.b64, { encoding: "base64", sigVerify: true, replaceRecentBlockhash: true, commitment: "processed", minContextSlot: 1 }], on);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.params[0], issued.b64);
  assert.deepEqual(r.params[1], { ...SIM_FORCED_CONFIG });
  assert.equal(r.params[1].sigVerify, false);
  assert.equal(r.params[1].replaceRecentBlockhash, false);
  assert.equal(r.messageSha256, issued.sha);
});

test("설정 없이 와도 서버 설정을 붙인다", () => {
  const r = checkSimulate([issued.b64], on);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.params[1], { ...SIM_FORCED_CONFIG });
});

test("시연 스위치가 꺼져 있으면 발급 거래라도 -32601", () => {
  const r = checkSimulate([issued.b64, { sigVerify: false }], { enabled: false, isIssued: onlyIssued });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, -32601);
});

test("서버가 발급하지 않은 거래는 -32602 (upstream에 가지 않는다)", () => {
  const other = issuedTx();
  let asked = "";
  const r = checkSimulate([other.b64, { sigVerify: false, replaceRecentBlockhash: false }], {
    enabled: true,
    isIssued: (sha) => ((asked = sha), onlyIssued(sha)),
  });
  assert.equal(asked, other.sha);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, -32602);
});

test("허용하지 않는 설정·모양은 -32602", () => {
  const cases: unknown[] = [
    [issued.b64, { accounts: { addresses: [], encoding: "base64" } }],
    [issued.b64, { innerInstructions: true }],
    [issued.b64, [1]],
    [issued.b64, { encoding: "base58" }],
    [issued.b64, {}, {}],
    ["A".repeat(2_004)],
    ["not base64!"],
    [123],
    [],
    "x",
  ];
  for (const p of cases) {
    const r = checkSimulate(p, on);
    assert.equal(r.ok, false, JSON.stringify(p).slice(0, 60));
    if (!r.ok) assert.equal(r.code, -32602);
  }
});

test("잘린 거래(서명 칸만)는 -32602", () => {
  const bytes = Buffer.from(issued.b64, "base64");
  const truncated = bytes.subarray(0, 1 + 64 * 2).toString("base64");
  const r = checkSimulate([truncated], on);
  assert.equal(r.ok, false);
});
