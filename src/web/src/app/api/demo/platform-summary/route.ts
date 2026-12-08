import { ok } from "@/lib/server/http";
import { requireDemo } from "@/lib/server/demo";
import { platformSummary } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/demo/platform-summary — 플랫폼 누적 몫 (검증용) */
export const GET = handle(async (ctx) => {
  requireDemo(ctx);
  return ok(await platformSummary(ctx));
});
