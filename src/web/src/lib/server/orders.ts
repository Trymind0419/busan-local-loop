// 주문 생성·조회·온체인 동기화·영수증 (api/orders.md).
import { PublicKey } from "@solana/web3.js";
import idlJson from "@shared/idl/ad_vault.json";
import { ORDER_AMOUNT_MAX, ORDER_AMOUNT_MIN, PROGRAM_ID } from "@shared/constants";
import { orderPda, vaultTokenPda } from "@shared/pda";
import { calcSplit } from "@shared/settlement";
import type { OrderResponse, OrderView, Receipt, RewardPreview } from "@/lib/types";
import { getLastAttempt } from "./attempts";
import { fetchOrderRecord, vaultBalance, type OrderRecordView } from "./chain";
import { getOnchainConfig, type Ctx } from "./ctx";
import { nowSec, getSetting, setSetting, tx } from "./db";
import { ApiError, isU64String, scrub } from "./http";

export interface OrderRow {
  order_id: string;
  merchant_id: string;
  merchant_wallet: string;
  receive_token_account: string;
  payment_mint: string;
  amount: number;
  ttl_seconds: number;
  created_at: number;
  expires_at: number;
  status: "pending" | "paid";
  tourist_wallet: string | null;
  creator_wallet: string | null;
  ad_fee: number | null;
  creator_share: number | null;
  point_share: number | null;
  platform_share: number | null;
  visit_seq: number | null;
  on_course: number | null;
  rewarded: number | null;
  paid_at: number | null;
  tx_signature: string | null;
  vault_balance_after: number | null;
}

export interface MerchantRow {
  id: string;
  name: string;
  category: string;
  wallet: string;
  receive_token_account: string;
  vault_pda: string;
  vault_token_account: string;
  sort_order: number;
}

export interface CourseRow {
  id: string;
  title: string;
  description: string | null;
  creator_id: string;
}

export interface CreatorRow {
  id: string;
  display_name: string;
  wallet: string;
  escrow_pda: string;
  escrow_token_account: string;
}

const PAY_DISCRIMINATOR = Buffer.from(
  (idlJson as { instructions: { name: string; discriminator: number[] }[] }).instructions.find((i) => i.name === "pay")!
    .discriminator,
);

export function getMerchant(ctx: Ctx, id: string): MerchantRow {
  const m = ctx.db.prepare("SELECT * FROM merchants WHERE id = ?").get(id) as MerchantRow | undefined;
  if (!m) throw new ApiError("MERCHANT_NOT_FOUND", "등록되지 않은 가게입니다", { merchant_id: id });
  return m;
}

export function listMerchants(ctx: Ctx): MerchantRow[] {
  return ctx.db.prepare("SELECT * FROM merchants ORDER BY sort_order, id").all() as unknown as MerchantRow[];
}

export function getOrderRow(ctx: Ctx, orderId: string): OrderRow {
  if (!isU64String(orderId)) throw new ApiError("INVALID_REQUEST", "주문 번호 형식이 올바르지 않습니다", { field: "order_id" });
  const row = ctx.db.prepare("SELECT * FROM orders WHERE order_id = ?").get(orderId) as OrderRow | undefined;
  if (!row) throw new ApiError("ORDER_NOT_FOUND", "주문을 찾을 수 없습니다", { order_id: orderId });
  return row;
}

export function orderView(ctx: Ctx, row: OrderRow, base: string): OrderView {
  const m = getMerchant(ctx, row.merchant_id);
  const web = `${base}/tourist/pay/${row.order_id}`;
  const status: OrderView["status"] = row.status === "paid" ? "paid" : nowSec() > row.expires_at ? "expired" : "pending";
  return {
    order_id: row.order_id,
    merchant_id: row.merchant_id,
    merchant_name: m.name,
    merchant_wallet: row.merchant_wallet,
    receive_token_account: row.receive_token_account,
    payment_mint: row.payment_mint,
    amount: row.amount,
    ttl_seconds: row.ttl_seconds,
    created_at: row.created_at,
    expires_at: row.expires_at,
    status,
    solana_pay_url: `solana:${base}/api/pay/${row.order_id}`,
    web_pay_url: web,
    phantom_browse_url: `https://phantom.com/ul/browse/${encodeURIComponent(web)}?ref=${encodeURIComponent(base)}`,
  };
}

/** POST /api/orders */
export async function createOrder(
  ctx: Ctx,
  body: { merchant_id?: unknown; amount?: unknown; ttl_seconds?: unknown },
): Promise<OrderRow> {
  const merchantId = typeof body.merchant_id === "string" ? body.merchant_id : "";
  const m = getMerchant(ctx, merchantId);
  const amount = body.amount;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < ORDER_AMOUNT_MIN || amount > ORDER_AMOUNT_MAX) {
    throw new ApiError("INVALID_REQUEST", `금액은 ${ORDER_AMOUNT_MIN.toLocaleString()}~${ORDER_AMOUNT_MAX.toLocaleString()}원 정수입니다`, {
      field: "amount",
    });
  }
  const ttl = body.ttl_seconds === undefined ? ctx.env.orderTtlDefault : body.ttl_seconds;
  if (ttl !== ctx.env.orderTtlDefault && ttl !== ctx.env.orderTtlTest) {
    throw new ApiError("INVALID_REQUEST", `만료는 ${ctx.env.orderTtlDefault}초 또는 ${ctx.env.orderTtlTest}초입니다`, { field: "ttl_seconds" });
  }
  // 1. 금고가 온체인에 있어야 주문을 만든다 (예치 먼저).
  const vaultInfo = await ctx.connection.getAccountInfo(new PublicKey(m.vault_pda), "confirmed");
  if (!vaultInfo) throw new ApiError("VAULT_NOT_FOUND", "가게 금고가 아직 없습니다. 먼저 예치해 주세요", { merchant_id: m.id });

  // 2·3. 채번 + 저장 (한 트랜잭션)
  return tx(ctx.db, () => {
    const last = BigInt(getSetting(ctx.db, "last_order_id") ?? "0");
    const byClock = BigInt(Date.now()) * 1000n;
    const id = last + 1n > byClock ? last + 1n : byClock;
    const created = nowSec();
    ctx.db
      .prepare(
        `INSERT INTO orders (order_id, merchant_id, merchant_wallet, receive_token_account, payment_mint, amount, ttl_seconds, created_at, expires_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      )
      .run(id.toString(), m.id, m.wallet, m.receive_token_account, ctx.mint.toBase58(), amount, ttl as number, created, created + (ttl as number));
    setSetting(ctx.db, "last_order_id", id.toString());
    return getOrderRow(ctx, id.toString());
  });
}

// ───────────── 코스 귀속 판정 (solana_pay §3.1 5단계 · orders §3 reward_preview) ─────────────

export interface CourseDecision {
  courseId: string | null;
  courseTitle: string | null;
  onCourse: boolean;
  creatorWallet: string;
}

export function defaultCreator(ctx: Ctx): CreatorRow {
  const c = (ctx.db.prepare("SELECT * FROM creators WHERE id = 'creator-1'").get() ??
    ctx.db.prepare("SELECT * FROM creators ORDER BY id LIMIT 1").get()) as CreatorRow | undefined;
  if (!c) throw new ApiError("INTERNAL", "제작자 시드가 없습니다");
  return c;
}

export function activeSelection(ctx: Ctx, wallet: string): { course_id: string | null; expires_at: number } | null {
  const s = ctx.db.prepare("SELECT course_id, expires_at FROM course_selections WHERE wallet = ?").get(wallet) as
    | { course_id: string | null; expires_at: number }
    | undefined;
  if (!s || s.expires_at < nowSec()) return null;
  return s;
}

export function decideCourse(ctx: Ctx, wallet: string, merchantId: string): CourseDecision {
  const fallback = defaultCreator(ctx);
  const sel = activeSelection(ctx, wallet);
  if (!sel?.course_id) return { courseId: null, courseTitle: null, onCourse: false, creatorWallet: fallback.wallet };
  const course = ctx.db
    .prepare(
      `SELECT c.id, c.title, cr.wallet AS creator_wallet,
              EXISTS(SELECT 1 FROM course_stops s WHERE s.course_id = c.id AND s.merchant_id = ?) AS has_stop
         FROM courses c JOIN creators cr ON cr.id = c.creator_id WHERE c.id = ?`,
    )
    .get(merchantId, sel.course_id) as { id: string; title: string; creator_wallet: string; has_stop: number } | undefined;
  if (!course) return { courseId: null, courseTitle: null, onCourse: false, creatorWallet: fallback.wallet };
  // 가게가 코스에 없거나, 결제 지갑이 그 코스의 제작자면 코스 밖 (제작자 자작 결제에 몫을 주지 않는다).
  if (!course.has_stop || course.creator_wallet === wallet) {
    return { courseId: course.id, courseTitle: course.title, onCourse: false, creatorWallet: fallback.wallet };
  }
  return { courseId: course.id, courseTitle: course.title, onCourse: true, creatorWallet: course.creator_wallet };
}

export async function rewardPreview(ctx: Ctx, row: OrderRow, wallet: string): Promise<RewardPreview> {
  const cfg = await getOnchainConfig(ctx);
  const d = decideCourse(ctx, wallet, row.merchant_id);
  const vault = await vaultBalance(ctx, row.merchant_wallet);
  const split = calcSplit(row.amount, true, cfg.bps);
  const adFee = Number(split.adFee);
  if (!d.onCourse) {
    return {
      course_id: d.courseId,
      course_title: d.courseTitle,
      on_course: false,
      status: "off_course",
      ad_fee: 0,
      creator_share: 0,
      point_share: 0,
      platform_share: 0,
      vault_balance: vault,
      reward_available: false,
    };
  }
  const available = vault >= adFee;
  return {
    course_id: d.courseId,
    course_title: d.courseTitle,
    on_course: true,
    status: available ? "reward" : "budget_short",
    ad_fee: adFee,
    creator_share: Number(split.creatorShare),
    point_share: Number(split.pointShare),
    platform_share: Number(split.platformShare),
    vault_balance: vault,
    reward_available: available,
  };
}

// ───────────── 온체인 동기화 (orders §3.1) ─────────────

/** pay 명령에서 order_record 계정의 위치 (IDL pay 계정 순서, solana_pay §4). */
const PAY_ORDER_RECORD_INDEX = 15;

/** OrderRecord PDA의 서명 목록에서 성공한 pay 거래를 찾는다 (실패 거래는 뺀다). 그 pay의 order_record 계정이 이 주문 PDA여야 한다. */
async function findPaySignature(ctx: Ctx, row: OrderRow): Promise<{ sig: string; vaultAfter: number | null } | null> {
  const pda = orderPda(new PublicKey(row.merchant_wallet), row.order_id)[0];
  const pdaStr = pda.toBase58();
  const sigs = await ctx.connection.getSignaturesForAddress(pda, { limit: 20 }, "confirmed");
  const okSigs = sigs.filter((s) => s.err == null).reverse(); // 가장 오래된 것부터
  const vaultToken = vaultTokenPda(new PublicKey(row.merchant_wallet))[0].toBase58();
  for (const s of okSigs) {
    const t = await ctx.connection.getTransaction(s.signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (!t || t.meta?.err) continue;
    const keys = t.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58());
    const isPay = t.transaction.message.compiledInstructions.some(
      (ix) =>
        keys[ix.programIdIndex] === PROGRAM_ID.toBase58() &&
        Buffer.from(ix.data).subarray(0, 8).equals(PAY_DISCRIMINATOR) &&
        keys[ix.accountKeyIndexes[PAY_ORDER_RECORD_INDEX]] === pdaStr,
    );
    if (!isPay) continue;
    const vaultIdx = keys.indexOf(vaultToken);
    const post = t.meta?.postTokenBalances?.find((b) => b.accountIndex === vaultIdx);
    return { sig: s.signature, vaultAfter: post ? Number(post.uiTokenAmount.amount) : null };
  }
  return null;
}

function markPaid(ctx: Ctx, row: OrderRow, r: OrderRecordView): void {
  // 체인 기록이 이 DB 주문과 같은지 먼저 본다. 다르면(같은 출연진 지갑을 쓰는 다른 DB가 같은 주문 번호를 결제한 경우 등)
  // 완료로 저장하지 않고 진단 오류를 낸다.
  const diff: string[] = [];
  if (r.merchant !== row.merchant_wallet) diff.push("가게");
  if (r.orderId !== row.order_id) diff.push("주문 번호");
  if (r.amount !== row.amount) diff.push(`금액(체인 ${r.amount})`);
  if (r.expiresAt !== row.expires_at) diff.push(`만료(체인 ${r.expiresAt})`);
  if (diff.length) {
    console.error("[orders] OrderRecord 불일치", row.order_id, diff.join(", "));
    throw new ApiError("INTERNAL", `온체인 주문 기록이 이 주문과 다릅니다: ${diff.join(", ")}`, { order_id: row.order_id });
  }
  ctx.db
    .prepare(
      `UPDATE orders
          SET status = 'paid', tourist_wallet = ?, creator_wallet = ?, ad_fee = ?, creator_share = ?,
              point_share = ?, platform_share = ?, visit_seq = ?, on_course = ?, rewarded = ?, paid_at = ?
        WHERE order_id = ? AND status = 'pending'`,
    )
    .run(
      r.tourist,
      r.creator,
      r.adFee,
      r.creatorShare,
      r.pointShare,
      r.platformShare,
      r.visitSeq,
      r.onCourse ? 1 : 0,
      r.rewarded ? 1 : 0,
      r.paidAt,
      row.order_id,
    );
}

/** pending이면 OrderRecord를 읽어 paid로 바꾸고, paid인데 서명이 없으면 다시 찾는다. 갱신된 행을 돌려준다. */
export async function syncOrder(ctx: Ctx, row: OrderRow): Promise<OrderRow> {
  if (row.status === "pending") {
    const rec = await fetchOrderRecord(ctx, row.merchant_wallet, row.order_id);
    if (!rec) return row;
    markPaid(ctx, row, rec);
    row = getOrderRow(ctx, row.order_id);
  }
  if (row.status === "paid" && !row.tx_signature) {
    // 서명 조회가 실패해도 완료 영수증(체인 OrderRecord에서 온 값)은 먼저 돌려주고, 거래 링크는 다음 조회에서 다시 찾는다.
    let found: Awaited<ReturnType<typeof findPaySignature>> = null;
    try {
      found = await findPaySignature(ctx, row);
    } catch (e) {
      console.error("[orders] 결제 거래 서명 조회 실패 (다음 조회에서 재시도)", row.order_id, scrub(e instanceof Error ? e.message : String(e)));
    }
    if (found) {
      ctx.db
        .prepare(
          "UPDATE orders SET tx_signature = ?, vault_balance_after = ? WHERE order_id = ? AND status = 'paid' AND tx_signature IS NULL",
        )
        .run(found.sig, found.vaultAfter, row.order_id);
      row = getOrderRow(ctx, row.order_id);
    }
  }
  return row;
}

/** 영수증의 코스: 서명 기록(같은 관광객·on_course·같은 제작자) 중 가장 최근 줄 → 없으면 제작자·가게로 찾는다. */
function receiptCourse(ctx: Ctx, row: OrderRow): { id: string; title: string } | null {
  if (!row.on_course) return null;
  const a = ctx.db
    .prepare(
      `SELECT c.id, c.title FROM order_attestations a JOIN courses c ON c.id = a.course_id
        WHERE a.order_id = ? AND a.tourist_wallet = ? AND a.on_course = 1 AND a.creator_wallet = ?
        ORDER BY a.id DESC LIMIT 1`,
    )
    .get(row.order_id, row.tourist_wallet, row.creator_wallet) as { id: string; title: string } | undefined;
  if (a) return a;
  const f = ctx.db
    .prepare(
      `SELECT c.id, c.title FROM courses c JOIN creators cr ON cr.id = c.creator_id
        WHERE cr.wallet = ? AND EXISTS(SELECT 1 FROM course_stops s WHERE s.course_id = c.id AND s.merchant_id = ?)
        ORDER BY c.id LIMIT 1`,
    )
    .get(row.creator_wallet, row.merchant_id) as { id: string; title: string } | undefined;
  return f ?? null;
}

export async function buildReceipt(ctx: Ctx, row: OrderRow): Promise<Receipt | null> {
  if (row.status !== "paid") return null;
  const cfg = await getOnchainConfig(ctx);
  const m = getMerchant(ctx, row.merchant_id);
  const creator = ctx.db.prepare("SELECT * FROM creators WHERE wallet = ?").get(row.creator_wallet) as CreatorRow | undefined;
  const onCourse = row.on_course === 1;
  const rewarded = row.rewarded === 1;
  const adFee = row.ad_fee ?? 0;
  const reward_status: Receipt["reward_status"] = !onCourse ? "off_course" : rewarded && adFee > 0 ? "rewarded" : "no_reward_budget";
  return {
    order_id: row.order_id,
    merchant: { id: m.id, name: m.name, wallet: m.wallet },
    tourist: row.tourist_wallet!,
    paid_at: row.paid_at!,
    amount: row.amount,
    merchant_received: row.amount,
    ad_fee: adFee,
    ad_fee_bps: cfg.bps.adFeeBps,
    splits: [
      {
        role: "creator",
        label: "코스 제작자 예정 수익",
        amount: row.creator_share ?? 0,
        bps: cfg.bps.creatorBps,
        account: creator?.escrow_token_account ?? "",
      },
      {
        role: "points",
        label: "관광객 포인트",
        amount: row.point_share ?? 0,
        bps: cfg.bps.pointBps,
        account: cfg.pointReserveToken.toBase58(),
      },
      {
        role: "platform",
        label: "플랫폼",
        amount: row.platform_share ?? 0,
        bps: 10_000 - cfg.bps.creatorBps - cfg.bps.pointBps,
        account: cfg.platformToken.toBase58(),
        includes_remainder: true,
      },
    ],
    creator_share: row.creator_share ?? 0,
    point_share: row.point_share ?? 0,
    platform_share: row.platform_share ?? 0,
    reward_status,
    on_course: onCourse,
    rewarded,
    course: receiptCourse(ctx, row),
    creator: row.creator_wallet!,
    visit_seq: row.visit_seq!,
    visit_label: row.visit_seq === 1 ? "신규" : "재방문",
    vault_balance_after: row.vault_balance_after,
    tx_signature: row.tx_signature,
    explorer_url: row.tx_signature ? ctx.explorerTx(row.tx_signature) : null,
    order_record: orderPda(new PublicKey(row.merchant_wallet), row.order_id)[0].toBase58(),
  };
}

/** GET /api/orders/{id} */
export async function getOrderResponse(ctx: Ctx, orderId: string, base: string, wallet: string | null): Promise<OrderResponse> {
  let row = getOrderRow(ctx, orderId);
  row = await syncOrder(ctx, row);
  let preview: RewardPreview | null = null;
  if (wallet) {
    try {
      new PublicKey(wallet);
    } catch {
      throw new ApiError("INVALID_REQUEST", "지갑 주소 형식이 올바르지 않습니다", { field: "wallet" });
    }
    preview = await rewardPreview(ctx, row, wallet);
  }
  return {
    order: orderView(ctx, row, base),
    reward_preview: preview,
    receipt: await buildReceipt(ctx, row),
    last_attempt: getLastAttempt(ctx.db, row.order_id),
  };
}

/** GET /api/orders?merchant_id= (목록은 가볍게 — pending은 동기화하지 않는다) */
export async function listOrders(ctx: Ctx, merchantId: string, limit: number, base: string) {
  getMerchant(ctx, merchantId);
  const rows = ctx.db
    .prepare("SELECT * FROM orders WHERE merchant_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?")
    .all(merchantId, Math.min(Math.max(limit, 1), 50)) as unknown as OrderRow[];
  const out = [];
  for (let r of rows) {
    if (r.status === "paid" && !r.tx_signature) {
      try {
        r = await syncOrder(ctx, r);
      } catch {
        /* 목록에서는 무시 */
      }
    }
    out.push({ ...orderView(ctx, r, base), receipt: await buildReceipt(ctx, r) });
  }
  return out;
}
