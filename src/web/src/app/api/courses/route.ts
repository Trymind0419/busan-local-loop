import { ok } from "@/lib/server/http";
import { listCourses } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/courses?recommended_only=1 — 코스 목록·추천 (금고 ≥ 3,000) */
export const GET = handle(async (ctx, req) => {
  const only = new URL(req.url).searchParams.get("recommended_only") === "1";
  return ok(await listCourses(ctx, only));
});
