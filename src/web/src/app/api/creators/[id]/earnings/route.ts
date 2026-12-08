import { ok } from "@/lib/server/http";
import { creatorEarnings } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/creators/{id}/earnings — 제작자 예정 수익 (온체인 CreatorEscrow) */
export const GET = handle<{ id: string }>(async (ctx, _req, { id }) => ok(await creatorEarnings(ctx, id)));
