// 조회 API (api/reads.md).
import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@shared/constants";
import { paymentAta } from "@shared/pda";
import { tokenBalance } from "@shared/token2022";
import type { Course, Dashboard, MerchantListItem, PublicConfig } from "@/lib/types";
import { creatorEscrow, touristPoints, vaultBalances, vaultState, visitCounts } from "./chain";
import type { Ctx } from "./ctx";
import { getSetting, nowSec } from "./db";
import { ApiError } from "./http";
import { getMerchant, listMerchants, listOrders, type CourseRow, type CreatorRow } from "./orders";

/** `localRequest`: 이 요청이 촬영 PC(localhost)에서 왔는가 (http.isLoopbackRequest). 데모 서명 버튼 표시를 정한다. */
export function publicConfig(ctx: Ctx, base: string, localRequest: boolean): PublicConfig {
  const devnet = ctx.env.cluster === "devnet";
  return {
    cluster: ctx.env.cluster,
    // 브라우저는 서버의 RPC 중계를 쓴다 (devnet RPC 키를 브라우저로 내보내지 않는다).
    rpc_url: `${base}/api/rpc`,
    program_id: PROGRAM_ID.toBase58(),
    payment_mint: ctx.mint.toBase58(),
    token_program: TOKEN_2022_PROGRAM_ID.toBase58(),
    min_recommend_balance: ctx.env.minRecommendBalance,
    order_ttl: { default: ctx.env.orderTtlDefault, test: ctx.env.orderTtlTest },
    demo_mode: ctx.env.demoMode,
    demo_skip_precheck: ctx.env.demoSkipPrecheck,
    demo_sign: ctx.env.demoMode && localRequest,
    explorer: devnet
      ? {
          tx: "https://explorer.solana.com/tx/{sig}?cluster=devnet",
          address: "https://explorer.solana.com/address/{addr}?cluster=devnet",
        }
      : {
          tx: ctx.explorerTx("{sig}").replace("%7Bsig%7D", "{sig}"),
          address: ctx.explorerAddress("{addr}").replace("%7Baddr%7D", "{addr}"),
        },
    public_base_url: base,
  };
}

/** GET /api/courses */
export async function listCourses(ctx: Ctx, recommendedOnly: boolean): Promise<{ min_recommend_balance: number; courses: Course[] }> {
  const courses = ctx.db.prepare("SELECT * FROM courses ORDER BY id").all() as unknown as CourseRow[];
  const merchants = listMerchants(ctx);
  const balances = await vaultBalances(ctx, merchants.map((m) => m.wallet));
  const bal = new Map(merchants.map((m, i) => [m.id, balances[i]]));
  const min = ctx.env.minRecommendBalance;
  const out: Course[] = courses.map((c) => {
    const creator = ctx.db.prepare("SELECT * FROM creators WHERE id = ?").get(c.creator_id) as unknown as CreatorRow;
    const stops = (
      ctx.db
        .prepare(
          `SELECT s.seq, s.merchant_id, m.name, m.category FROM course_stops s JOIN merchants m ON m.id = s.merchant_id
            WHERE s.course_id = ? ORDER BY s.seq`,
        )
        .all(c.id) as { seq: number; merchant_id: string; name: string; category: string }[]
    ).map((s) => {
      const vault_balance = bal.get(s.merchant_id) ?? 0;
      return { ...s, vault_balance, recommended: vault_balance >= min };
    });
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      creator: { id: creator.id, wallet: creator.wallet, display_name: creator.display_name },
      stops: recommendedOnly ? stops.filter((s) => s.recommended) : stops,
    };
  });
  return { min_recommend_balance: min, courses: out };
}

/** GET /api/merchants */
export async function merchantList(ctx: Ctx): Promise<MerchantListItem[]> {
  const ms = listMerchants(ctx);
  const balances = await vaultBalances(ctx, ms.map((m) => m.wallet));
  return ms.map((m, i) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    wallet: m.wallet,
    vault_balance: balances[i],
    recommended: balances[i] >= ctx.env.minRecommendBalance,
  }));
}

/** GET /api/merchants/{id}/dashboard */
export async function dashboard(ctx: Ctx, merchantId: string, base: string): Promise<Dashboard> {
  const m = getMerchant(ctx, merchantId);
  const [v, walletBal] = await Promise.all([
    vaultState(ctx, m.wallet),
    tokenBalance(ctx.connection, new PublicKey(m.receive_token_account)),
  ]);
  const min = ctx.env.minRecommendBalance;
  const s = v.stats;
  const summary =
    s && s.reward_payments > 0
      ? `광고비 ${s.total_ad_fee.toLocaleString("ko-KR")}원으로 매출 ${s.reward_sales.toLocaleString("ko-KR")}원이 생겼습니다 — 신규 ${s.new_visitors}건 · 재방문 ${s.repeat_payments}건`
      : null;
  return {
    merchant: { id: m.id, name: m.name, wallet: m.wallet, category: m.category },
    vault: v.exists
      ? {
          vault_pda: m.vault_pda,
          vault_token_account: m.vault_token_account,
          balance: v.balance,
          recommended: v.balance >= min,
          min_recommend_balance: min,
          explorer_url: ctx.explorerAddress(m.vault_pda),
        }
      : null,
    stats: s,
    summary,
    wallet_token_balance: Number(walletBal),
    recent_orders: await listOrders(ctx, m.id, 5, base),
  };
}

/** GET /api/creators/{id}/earnings */
export async function creatorEarnings(ctx: Ctx, creatorId: string) {
  const c = ctx.db.prepare("SELECT * FROM creators WHERE id = ?").get(creatorId) as CreatorRow | undefined;
  if (!c) throw new ApiError("CREATOR_NOT_FOUND", "등록되지 않은 제작자입니다", { creator_id: creatorId });
  const course = ctx.db.prepare("SELECT id, title FROM courses WHERE creator_id = ? ORDER BY id LIMIT 1").get(c.id) as
    | { id: string; title: string }
    | undefined;
  const escrow = await creatorEscrow(ctx, c.wallet);
  const recent = (
    ctx.db
      .prepare(
        `SELECT o.order_id, m.name AS merchant_name, o.creator_share, o.tx_signature, o.paid_at, o.amount, o.visit_seq
           FROM orders o JOIN merchants m ON m.id = o.merchant_id
          WHERE o.status = 'paid' AND o.creator_wallet = ? AND o.creator_share > 0
          ORDER BY o.paid_at DESC LIMIT 20`,
      )
      .all(c.wallet) as { order_id: string; merchant_name: string; creator_share: number; tx_signature: string | null; paid_at: number; amount: number; visit_seq: number }[]
  ).map((r) => ({ ...r, explorer_url: r.tx_signature ? ctx.explorerTx(r.tx_signature) : null }));
  return {
    creator: { id: c.id, wallet: c.wallet, display_name: c.display_name },
    escrow: {
      pda: c.escrow_pda,
      token_account: c.escrow_token_account,
      pending_amount: escrow.pending_amount,
      reward_payments: escrow.reward_payments,
      explorer_url: ctx.explorerAddress(c.escrow_pda),
    },
    course: course ?? null,
    recent,
  };
}

/** GET /api/tourist/{wallet}/summary */
export async function touristSummary(ctx: Ctx, wallet: string) {
  let w: PublicKey;
  try {
    w = new PublicKey(wallet);
  } catch {
    throw new ApiError("INVALID_REQUEST", "지갑 주소 형식이 올바르지 않습니다", { field: "wallet" });
  }
  const ms = listMerchants(ctx);
  const [tok, sol, pts, visits] = await Promise.all([
    tokenBalance(ctx.connection, paymentAta(w, ctx.mint)),
    ctx.connection.getBalance(w, "confirmed"),
    touristPoints(ctx, wallet),
    visitCounts(ctx, ms.map((m) => m.wallet), wallet),
  ]);
  return {
    wallet,
    token_balance: Number(tok),
    sol_balance: sol / 1e9,
    points: pts,
    visits: ms.map((m, i) => ({ merchant_id: m.id, name: m.name, paid_count: visits[i] })).filter((v) => v.paid_count > 0),
  };
}

// ───────────── 코스 선택 ─────────────

export function putCourseSelection(ctx: Ctx, body: { wallet?: unknown; course_id?: unknown }) {
  if (typeof body.wallet !== "string") throw new ApiError("INVALID_REQUEST", "지갑 주소가 필요합니다", { field: "wallet" });
  try {
    new PublicKey(body.wallet);
  } catch {
    throw new ApiError("INVALID_REQUEST", "지갑 주소 형식이 올바르지 않습니다", { field: "wallet" });
  }
  const courseId = body.course_id === null || body.course_id === undefined ? null : body.course_id;
  if (courseId !== null) {
    if (typeof courseId !== "string") throw new ApiError("INVALID_REQUEST", "course_id 형식 오류", { field: "course_id" });
    const c = ctx.db.prepare("SELECT id FROM courses WHERE id = ?").get(courseId);
    if (!c) throw new ApiError("COURSE_NOT_FOUND", "코스를 찾을 수 없습니다", { course_id: courseId });
  }
  const t = nowSec();
  const exp = t + 3600;
  ctx.db
    .prepare(
      `INSERT INTO course_selections (wallet, course_id, selected_at, expires_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(wallet) DO UPDATE SET course_id = excluded.course_id, selected_at = excluded.selected_at, expires_at = excluded.expires_at`,
    )
    .run(body.wallet, courseId as string | null, t, exp);
  return { wallet: body.wallet, course_id: courseId, expires_at: exp };
}

export function getCourseSelection(ctx: Ctx, wallet: string) {
  try {
    new PublicKey(wallet);
  } catch {
    throw new ApiError("INVALID_REQUEST", "지갑 주소 형식이 올바르지 않습니다", { field: "wallet" });
  }
  const s = ctx.db.prepare("SELECT course_id, expires_at FROM course_selections WHERE wallet = ?").get(wallet) as
    | { course_id: string | null; expires_at: number }
    | undefined;
  if (!s || s.expires_at < nowSec()) return { course_id: null, expires_at: null };
  return s;
}

export async function platformSummary(ctx: Ctx) {
  const pt = ctx.dep.platform!;
  const [bal, reserve] = await Promise.all([
    tokenBalance(ctx.connection, new PublicKey(pt.token_account)),
    tokenBalance(ctx.connection, new PublicKey(ctx.dep.point_reserve_token!)),
  ]);
  const baseline = Number(getSetting(ctx.db, "platform_baseline") ?? "0");
  return {
    platform_wallet: pt.wallet,
    platform_token_account: pt.token_account,
    balance: Number(bal),
    baseline,
    cumulative_share: Number(bal) - baseline,
    point_reserve_balance: Number(reserve),
  };
}
