import { baseUrl, ok } from "@/lib/server/http";
import { dashboard } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/merchants/{id}/dashboard — 금고·성과 리포트(온체인 신규/재방문)·최근 주문 */
export const GET = handle<{ id: string }>(async (ctx, req, { id }) =>
  ok(await dashboard(ctx, id, baseUrl(req, ctx.env.publicBaseUrl))),
);
