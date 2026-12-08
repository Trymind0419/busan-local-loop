// 화면 API 오류 문구 (lib/client/util.ts api·toHttpError, lib/client/chain.ts describeFailure).
// 2026-12-08 17:22 재현: 서버가 꺼진 동안 Cloudflare 터널이 502 오류 HTML을 돌려줬고, 화면이 그 HTML을 오류 문구로 보였다.
// 실행: cd src/web && bun run test   (네트워크에 연결하지 않는다 — fetch를 바꿔 끼운다)
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { api, HttpError, SERVER_UNREACHABLE, toHttpError, UNREACHABLE_MESSAGE } from "@/lib/client/util";
import { describeFailure } from "@/lib/client/chain";

const CLOUDFLARE_502 =
  '<!doctype html> <!--[if lt IE 7]> <html class="no-js ie6 oldie" lang="en-US"> <![endif]--> <head><title>Bad gateway | example.trycloudflare.com | Cloudflare</title></head><body>Error code 502</body></html>';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(impl: () => Promise<Response>) {
  globalThis.fetch = (async () => impl()) as typeof fetch;
}

async function caught(p: Promise<unknown>): Promise<HttpError> {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof HttpError, `HttpError가 아님: ${String(e)}`);
    return e;
  }
  assert.fail("오류가 나야 한다");
}

test("502 + Cloudflare HTML 본문 → HTML을 보이지 않고 연결 문구", async () => {
  stubFetch(async () => new Response(CLOUDFLARE_502, { status: 502, headers: { "content-type": "text/html" } }));
  const e = await caught(api("/api/orders/1"));
  assert.equal(e.status, 502);
  assert.equal(e.code, SERVER_UNREACHABLE);
  assert.equal(e.message, UNREACHABLE_MESSAGE);
  assert.ok(!e.message.includes("<"));
});

test("Cloudflare 520~530·503·504도 연결 문구", () => {
  for (const s of [503, 504, 520, 522, 524, 530]) {
    const e = toHttpError(s, CLOUDFLARE_502);
    assert.equal(e.code, SERVER_UNREACHABLE, `HTTP ${s}`);
    assert.ok(!e.message.includes("<"), `HTTP ${s}`);
  }
});

test("서버 JSON 오류 본문 → 지금처럼 그 code·message·details", async () => {
  const body = { error: { code: "ORDER_EXPIRED", message: "주문이 만료되었습니다", details: { expires_at: 123 } } };
  stubFetch(async () => new Response(JSON.stringify(body), { status: 409, headers: { "content-type": "application/json" } }));
  const e = await caught(api("/api/pay/1", { method: "POST", json: { account: "x" } }));
  assert.equal(e.status, 409);
  assert.equal(e.code, "ORDER_EXPIRED");
  assert.equal(e.message, "주문이 만료되었습니다");
  assert.deepEqual(e.details, { expires_at: 123 });
});

test("Solana Pay 형식 {message, code}와 게이트웨이 상태의 JSON 메시지는 그대로 쓴다", () => {
  const sp = toHttpError(400, JSON.stringify({ message: "결제 토큰이 부족합니다", code: "INSUFFICIENT_TOKEN" }));
  assert.equal(sp.code, "INSUFFICIENT_TOKEN");
  assert.equal(sp.message, "결제 토큰이 부족합니다");
  const rpc = toHttpError(502, JSON.stringify({ error: { code: "RPC_ERROR", message: "devnet RPC 응답이 없습니다" } }));
  assert.equal(rpc.code, "RPC_ERROR");
  assert.equal(rpc.message, "devnet RPC 응답이 없습니다");
});

test("JSON이 아닌 429·5xx(HTML 500 포함) → 연결 실패 SERVER_UNREACHABLE (ADR-018 #3, 4c 재검수)", () => {
  for (const s of [429, 500, 501, 507]) {
    const e = toHttpError(s, "<html><body>Internal Server Error</body></html>");
    assert.equal(e.code, SERVER_UNREACHABLE, `HTTP ${s}`);
    assert.equal(e.message, UNREACHABLE_MESSAGE, `HTTP ${s}`);
    assert.equal(e.status, s);
  }
  assert.equal(toHttpError(500, "").code, SERVER_UNREACHABLE, "빈 본문 500");
  assert.equal(toHttpError(429, "Too Many Requests").code, SERVER_UNREACHABLE, "글자 본문 429");
});

test("형식이 맞는 업무 오류(JSON code)와 JSON이 아닌 4xx는 지금처럼", () => {
  const noMsg = toHttpError(404, JSON.stringify({ error: { code: "ORDER_NOT_FOUND" } }));
  assert.equal(noMsg.code, "ORDER_NOT_FOUND");
  assert.equal(noMsg.message, "요청을 처리하지 못했어요 (HTTP 404)");
  const html404 = toHttpError(404, "<html><body>Not Found</body></html>");
  assert.equal(html404.code, "HTTP_404");
  assert.equal(html404.message, "요청을 처리하지 못했어요 (HTTP 404)");
  const internal = toHttpError(500, JSON.stringify({ error: { code: "INTERNAL", message: "서버 오류" } }));
  assert.equal(internal.code, "INTERNAL", "서버가 보낸 JSON 500은 업무 오류 그대로");
  const codeOnly = toHttpError(500, JSON.stringify({ error: { code: "INTERNAL" } }));
  assert.equal(codeOnly.code, "INTERNAL", "코드가 있는 JSON 500은 그 코드");
  const rate = toHttpError(429, JSON.stringify({ jsonrpc: "2.0", error: { code: -32005, message: "요청이 너무 많습니다" } }));
  assert.equal(rate.message, "요청이 너무 많습니다", "메시지가 있는 JSON 429는 그 메시지");
});

test("fetch 자체가 실패(네트워크 끊김) → status 0 연결 문구", async () => {
  stubFetch(async () => {
    throw new TypeError("Failed to fetch");
  });
  const e = await caught(api("/api/orders/1"));
  assert.equal(e.status, 0);
  assert.equal(e.code, SERVER_UNREACHABLE);
  assert.equal(e.message, UNREACHABLE_MESSAGE);
});

test("호출한 쪽이 취소한 요청(AbortError)은 연결 오류로 바꾸지 않는다", async () => {
  stubFetch(async () => {
    throw new DOMException("The operation was aborted.", "AbortError");
  });
  await assert.rejects(api("/api/orders/1"), (e: Error) => e.name === "AbortError");
});

test("성공 응답은 지금처럼 JSON 본문", async () => {
  stubFetch(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
  assert.deepEqual(await api("/api/config"), { ok: 1 });
});

test("RPC 중계가 HTML 502를 돌려준 거래 오류도 본문을 보이지 않는다 (describeFailure)", () => {
  const f = describeFailure([], `502 Bad Gateway: ${CLOUDFLARE_502}`);
  assert.equal(f.kind, "unreachable"); // 체인 거절("other")과 구분한다 (4c 검수 🔴2)
  assert.equal(f.text, UNREACHABLE_MESSAGE);
  assert.ok(!f.text.includes("<"));
  assert.equal(describeFailure([], "TypeError: Failed to fetch").text, UNREACHABLE_MESSAGE);
  // 프로그램 거절은 그대로
  assert.equal(describeFailure(["Program log: AnchorError ... Error Number: 6001."], "Simulation failed").kind, "expired");
});
