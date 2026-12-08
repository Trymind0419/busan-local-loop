import { baseUrl, isLoopbackRequest, ok } from "@/lib/server/http";
import { publicConfig } from "@/lib/server/reads";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/config — 화면이 쓰는 공개 설정 (비밀 없음). `demo_sign`은 요청마다 다르다 (터널이면 false). */
export const GET = handle((ctx, req) =>
  ok(publicConfig(ctx, baseUrl(req, ctx.env.publicBaseUrl), isLoopbackRequest(req))),
);
