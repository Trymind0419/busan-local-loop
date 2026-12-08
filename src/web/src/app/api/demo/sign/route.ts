import { ok, readJson, requireLoopback } from "@/lib/server/http";
import { assistSign, requireDemo } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/sign {key, transaction} — 데모 지갑 서명 보조 (reads §6, DEMO_MODE 전용).
 * 휴대폰·브라우저 지갑 없이 찍을 때 .keys/의 관광객·가게 키로 서명만 해 준다. 전송은 화면이 한다.
 * 촬영 PC(localhost)에서 온 요청만, 서버가 방금 발급한 거래만 서명한다 (ADR-015).
 */
export const POST = handle(async (ctx, req) => {
  requireDemo(ctx);
  requireLoopback(req);
  return ok(assistSign(ctx, await readJson(req)));
});
