import { ApiError, ok, readJson } from "@/lib/server/http";
import { getCourseSelection, putCourseSelection } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** PUT /api/tourist/course {wallet, course_id|null} — 관광객 지갑에 코스 연결 (1시간) */
export const PUT = handle(async (ctx, req) => ok(putCourseSelection(ctx, await readJson(req))));

/** GET /api/tourist/course?wallet= */
export const GET = handle(async (ctx, req) => {
  const wallet = new URL(req.url).searchParams.get("wallet");
  if (!wallet) throw new ApiError("INVALID_REQUEST", "wallet이 필요합니다", { field: "wallet" });
  return ok(getCourseSelection(ctx, wallet));
});
