import { baseUrl, ok } from "@/lib/server/http";
import { publicConfig } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/config — 화면이 쓰는 공개 설정 (비밀 없음). */
export const GET = handle((ctx, req) => ok(publicConfig(ctx, baseUrl(req, ctx.env.publicBaseUrl))));
