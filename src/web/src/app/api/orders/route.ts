import { baseUrl, ok, readJson } from "@/lib/server/http";
import { createOrder, listOrders, orderView } from "@/lib/server/orders";
import { handle } from "@/lib/server/route";
import { ApiError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST /api/orders — 주문 생성 (가게 화면) */
export const POST = handle(async (ctx, req) => {
  const body = await readJson<{ merchant_id?: unknown; amount?: unknown; ttl_seconds?: unknown }>(req);
  const row = await createOrder(ctx, body);
  return ok({ order: orderView(ctx, row, baseUrl(req, ctx.env.publicBaseUrl)) }, 201);
});

/** GET /api/orders?merchant_id=&limit= — 가게 최근 주문 */
export const GET = handle(async (ctx, req) => {
  const u = new URL(req.url);
  const merchantId = u.searchParams.get("merchant_id");
  if (!merchantId) throw new ApiError("INVALID_REQUEST", "merchant_id가 필요합니다", { field: "merchant_id" });
  const limit = Number(u.searchParams.get("limit") ?? "20") || 20;
  return ok({ orders: await listOrders(ctx, merchantId, limit, baseUrl(req, ctx.env.publicBaseUrl)) });
});
