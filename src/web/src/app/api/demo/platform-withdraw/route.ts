import { ok, readJson } from "@/lib/server/http";
import { platformWithdraw } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** POST /api/demo/platform-withdraw — 시연 5 "플랫폼 키로 인출 시도" (6006 거절 기대) */
export const POST = handle(async (ctx, req) => ok(await platformWithdraw(ctx, await readJson(req))));
