import { ok, readJson } from "@/lib/server/http";
import { tamperAttempt } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** POST /api/demo/tamper-attempt {order_id, tamper: amount|merchant} — 시연 3 변조 거래 거절 (서명 검증 실패 기대) */
export const POST = handle(async (ctx, req) => ok(await tamperAttempt(ctx, await readJson(req))));
