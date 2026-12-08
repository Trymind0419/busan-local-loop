import { ok } from "@/lib/server/http";
import { merchantList } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/merchants — 가게 A/B 전환 목록 */
export const GET = handle(async (ctx) => ok({ merchants: await merchantList(ctx) }));
