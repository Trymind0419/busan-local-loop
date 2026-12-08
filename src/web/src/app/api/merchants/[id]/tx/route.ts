import { ok, readJson } from "@/lib/server/http";
import { buildMerchantTx } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/**
 * POST /api/merchants/{id}/tx {action: deposit|withdraw, amount, wallet}
 * 예치·인출 거래를 src/shared/tx.ts로 조립만 해서 돌려준다 (서명 없음). 서명·전송은 가게 지갑이 한다.
 * 연결한 지갑이 그 가게 지갑이 아니면 만들지 않는다 (WALLET_MISMATCH).
 */
export const POST = handle<{ id: string }>(async (ctx, req, { id }) => ok(await buildMerchantTx(ctx, id, await readJson(req))));
