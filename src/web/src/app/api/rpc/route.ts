import { NextResponse } from "next/server";
import { nowSec } from "@/lib/server/db";
import { NO_STORE, scrub } from "@/lib/server/http";
import { handle } from "@/lib/server/route";
import { checkSimulate, SIM_ISSUED_TTL_SEC } from "@/lib/server/rpcGuard";

export const dynamic = "force-dynamic";

// 브라우저용 RPC 중계 (reads §0). devnet RPC 주소(키 포함)는 서버에만 있다.
// 화면(lib/client/chain.ts)이 실제로 부르는 메서드만 통과시킨다: 전송, 서명 상태, 실패 로그 조회,
// 거절 확인 버튼의 시뮬레이션(보내지 않음 — 시연 스위치·서버 발급 거래·고정 설정만, lib/server/rpcGuard.ts).
const ALLOWED = new Set(["sendTransaction", "getSignatureStatuses", "getTransaction", "simulateTransaction"]);
const MAX_BODY_BYTES = 16 * 1024; // 거래 1건(1,232바이트) base64 ≈ 1.7KB
const MAX_BATCH = 5;
const MAX_SIGS = 10; // getSignatureStatuses 한 번에 볼 서명 수
const UPSTREAM_TIMEOUT_MS = 15_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 120; // 클라이언트당 1분에 120건 (화면 폴링 1.5초 간격 ≈ 40건)

type RpcReq = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };

const g = globalThis as unknown as { __rpcRate?: Map<string, { start: number; n: number }> };
const rate = (g.__rpcRate ??= new Map());

function clientKey(req: Request): string {
  const h = req.headers;
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

function rateLimited(key: string): boolean {
  const now = Date.now();
  if (rate.size > 1000) for (const [k, v] of rate) if (now - v.start > RATE_WINDOW_MS) rate.delete(k);
  const r = rate.get(key);
  if (!r || now - r.start > RATE_WINDOW_MS) {
    rate.set(key, { start: now, n: 1 });
    return false;
  }
  r.n += 1;
  return r.n > RATE_MAX;
}

function rpcError(id: unknown, code: number, message: string, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status, headers: NO_STORE });
}

/** 메서드별 인자 모양 검사 (문자열 길이·배열 길이). 틀리면 이유를 돌려준다. */
function badParams(r: RpcReq): string | null {
  const p = r.params;
  if (!Array.isArray(p) || p.length < 1 || p.length > 2) return "params는 1~2개 배열";
  if (r.method === "sendTransaction") {
    return typeof p[0] === "string" && p[0].length <= 2_000 ? null : "거래 문자열 길이";
  }
  if (r.method === "getSignatureStatuses") {
    return Array.isArray(p[0]) && p[0].length >= 1 && p[0].length <= MAX_SIGS && p[0].every((s) => typeof s === "string" && s.length <= 100)
      ? null
      : `서명 1~${MAX_SIGS}개`;
  }
  return typeof p[0] === "string" && p[0].length <= 100 ? null : "서명 문자열";
}

/** POST /api/rpc — JSON-RPC 한 건 또는 묶음(최대 5건). */
export const POST = handle(async (ctx, req) => {
  if (rateLimited(clientKey(req))) return rpcError(null, -32005, "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요", 429);
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_BODY_BYTES) return rpcError(null, -32600, "요청이 너무 큽니다", 413);
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return rpcError(null, -32600, "요청이 너무 큽니다", 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return rpcError(null, -32700, "JSON 형식 오류", 400);
  }
  const list: unknown[] = Array.isArray(body) ? body : [body];
  if (!list.length || list.length > MAX_BATCH) return rpcError(null, -32600, `요청은 1~${MAX_BATCH}건`, 400);
  // 서버가 방금 발급한 결제 거래인지 (POST /api/pay가 order_attestations에 남긴 메시지 해시)
  const isIssued = (sha: string) =>
    Boolean(
      ctx.db
        .prepare(`SELECT 1 FROM order_attestations WHERE message_sha256 = ? AND signed_at >= ? LIMIT 1`)
        .get(sha, nowSec() - SIM_ISSUED_TTL_SEC),
    );
  const forward: RpcReq[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return rpcError(null, -32600, "요청 형식 오류", 400);
    const r = item as RpcReq;
    if (typeof r.method !== "string" || !ALLOWED.has(r.method)) {
      return rpcError(r.id, -32601, `허용되지 않은 메서드: ${String(r.method).slice(0, 40)}`);
    }
    if (r.method === "simulateTransaction") {
      // 요청의 설정은 upstream에 보내지 않는다. 검사를 통과하면 서버가 정한 설정으로 바꿔 보낸다.
      const sim = checkSimulate(r.params, { enabled: ctx.env.demoSkipPrecheck, isIssued });
      if (!sim.ok) return rpcError(r.id, sim.code, sim.message);
      forward.push({ ...r, params: sim.params });
      continue;
    }
    const why = badParams(r);
    if (why) return rpcError(r.id, -32602, `인자 오류: ${why}`);
    forward.push(r);
  }

  let upstream: Response;
  try {
    upstream = await fetch(ctx.env.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 원문이 아니라 검사한 요청을 다시 직렬화해 보낸다 (시뮬레이션 설정 덮어쓰기 반영).
      body: JSON.stringify(Array.isArray(body) ? forward : forward[0]),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    console.error("[rpc]", scrub(e instanceof Error ? e.message : String(e)));
    return rpcError(null, -32603, "네트워크 오류입니다. 잠시 후 다시 시도해 주세요", 502);
  }
  if (!upstream.ok) {
    // upstream 오류 본문은 돌려주지 않는다 (RPC 제공자 안내·주소가 섞일 수 있다).
    console.error("[rpc] upstream HTTP", upstream.status);
    return rpcError(null, -32603, `RPC 오류 (HTTP ${upstream.status}). 잠시 후 다시 시도해 주세요`, upstream.status === 429 ? 429 : 502);
  }
  // 정상 응답(JSON-RPC 결과·시뮬레이션 오류 로그)은 화면이 오류 번호를 읽어야 하므로 그대로 넘기되, URL은 가린다.
  return new NextResponse(scrub(await upstream.text()), {
    status: 200,
    headers: { "Content-Type": "application/json", ...NO_STORE },
  });
});
