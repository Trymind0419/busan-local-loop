import { ok, readJson } from "@/lib/server/http";
import { assistSign } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/sign {key, transaction} — 데모 지갑 서명 보조 (reads §6, DEMO_MODE 전용).
 * 휴대폰·브라우저 지갑 없이 찍을 때 .keys/의 관광객·가게 키로 서명만 해 준다. 전송은 화면이 한다.
 */
export const POST = handle(async (ctx, req) => ok(assistSign(ctx, await readJson(req))));
