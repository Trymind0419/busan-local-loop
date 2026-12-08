import { ok, readJson, requireLoopback } from "@/lib/server/http";
import { platformWithdraw, requireDemo } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** POST /api/demo/platform-withdraw — 시연 5 "플랫폼 키로 인출 시도" (6006 거절 기대). 촬영 PC에서만 (ADR-015). */
export const POST = handle(async (ctx, req) => {
  requireDemo(ctx);
  requireLoopback(req);
  return ok(await platformWithdraw(ctx, await readJson(req)));
});
