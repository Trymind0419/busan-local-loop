import { baseUrl, ok } from "@/lib/server/http";
import { getOrderResponse } from "@/lib/server/orders";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/orders/{id}?wallet= — 주문 조회 + 온체인 동기화 + 예상 보상 + 영수증 */
export const GET = handle<{ id: string }>(async (ctx, req, { id }) => {
  const wallet = new URL(req.url).searchParams.get("wallet");
  return ok(await getOrderResponse(ctx, id, baseUrl(req, ctx.env.publicBaseUrl), wallet));
});
