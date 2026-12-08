import { ok } from "@/lib/server/http";
import { touristSummary } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/tourist/{wallet}/summary — 토큰·SOL·포인트·방문 */
export const GET = handle<{ wallet: string }>(async (ctx, _req, { wallet }) => ok(await touristSummary(ctx, wallet)));
