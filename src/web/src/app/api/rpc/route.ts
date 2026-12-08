import { NextResponse } from "next/server";
import { ApiError, NO_STORE, readJson } from "@/lib/server/http";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

// 브라우저용 RPC 중계. devnet RPC 주소(키 포함)는 서버에만 있다. 화면에 필요한 메서드만 통과시킨다.
const ALLOWED = new Set([
  "getLatestBlockhash",
  "isBlockhashValid",
  "sendTransaction",
  "simulateTransaction",
  "getSignatureStatuses",
  "getTransaction",
  "getAccountInfo",
  "getMultipleAccounts",
  "getBalance",
  "getTokenAccountBalance",
  "getBlockHeight",
  "getSlot",
  "getEpochInfo",
  "getGenesisHash",
  "getVersion",
  "getHealth",
  "getFeeForMessage",
  "getMinimumBalanceForRentExemption",
]);

type RpcReq = { jsonrpc: string; id: unknown; method: string; params?: unknown };

/** POST /api/rpc — JSON-RPC 한 건 또는 묶음. */
export const POST = handle(async (ctx, req) => {
  const body = await readJson<RpcReq | RpcReq[]>(req);
  const list = Array.isArray(body) ? body : [body];
  if (!list.length || list.length > 20) throw new ApiError("INVALID_REQUEST", "요청 수 오류");
  for (const r of list) {
    if (!r || typeof r.method !== "string" || !ALLOWED.has(r.method)) {
      return NextResponse.json(
        { jsonrpc: "2.0", id: r?.id ?? null, error: { code: -32601, message: `허용되지 않은 메서드: ${String(r?.method)}` } },
        { status: 200, headers: NO_STORE },
      );
    }
  }
  const upstream = await fetch(ctx.env.rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "Content-Type": "application/json", ...NO_STORE },
  });
});
