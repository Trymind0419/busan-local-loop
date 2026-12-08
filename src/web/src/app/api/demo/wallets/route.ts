import { ok } from "@/lib/server/http";
import { demoWallets, requireDemo } from "@/lib/server/demo";
import { handle } from "@/lib/server/route";

export const dynamic = "force-dynamic";

/** GET /api/demo/wallets — 서명 보조로 쓸 수 있는 데모 지갑 (공개 주소뿐) */
export const GET = handle(async (ctx) => {
  requireDemo(ctx);
  return ok({ wallets: demoWallets(ctx) });
});
