import { NextResponse } from "next/server";
import { recordAttemptSafe } from "@/lib/server/attempts";
import { baseUrl, CORS, NO_STORE, toApiError } from "@/lib/server/http";
import { buildPay, payMetadata } from "@/lib/server/pay";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/pay/{id} — Solana Pay 메타데이터 {label, icon} */
export const GET = handle<{ id: string }>(
  (ctx, req, { id }) =>
    NextResponse.json(payMetadata(ctx, id, baseUrl(req, ctx.env.publicBaseUrl)), { headers: { ...NO_STORE, ...CORS } }),
  { solanaPay: true },
);

/** POST /api/pay/{id}?reward=0 — 거래 조립 + platform_signer 부분 서명. 본문 {account} */
export const POST = handle<{ id: string }>(
  async (ctx, req, { id }) => {
    const u = new URL(req.url);
    let account: unknown;
    try {
      account = ((await req.json()) as { account?: unknown }).account;
    } catch {
      account = undefined;
    }
    let r: Awaited<ReturnType<typeof buildPay>>;
    try {
      r = await buildPay(ctx, id, account, u.searchParams.get("reward") === "0", baseUrl(req, ctx.env.publicBaseUrl));
    } catch (e) {
      // 거절 이유를 주문에 남긴다 — Phantom이 보여 주지 않으므로 가게 화면이 last_attempt로 띄운다 (ADR-016). 응답은 그대로.
      const err = toApiError(e);
      recordAttemptSafe(ctx.db, id, account, { kind: "rejected", error: err });
      throw err;
    }
    recordAttemptSafe(ctx.db, id, account, {
      kind: "issued",
      message: r.message,
      details: { on_course: r.on_course, expect_reward: r.expect_reward },
    });
    return NextResponse.json(
      {
        transaction: r.transaction,
        message: r.message,
        // 아래는 규격 밖 추가 필드 (웹 결제 화면용 — 지갑은 무시한다)
        on_course: r.on_course,
        expect_reward: r.expect_reward,
        order_record: r.order_record,
        message_sha256: r.message_sha256,
        last_valid_block_height: r.last_valid_block_height,
      },
      { headers: { ...NO_STORE, ...CORS } },
    );
  },
  { solanaPay: true },
);

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
