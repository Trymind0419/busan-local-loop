// Solana Pay transaction request — POST /api/pay/{order_id} 의 서버 처리 (solana_pay §3·§4·§5).
// 서버가 돈을 움직일 수 있는 유일한 길: DB 주문과 일치하는 pay 거래에 platform_signer 공동 서명.
import { createHash } from "node:crypto";
import { PublicKey, Transaction } from "@solana/web3.js";
import { SYSTEM_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@shared/constants";
import {
  configPda,
  creatorPda,
  creatorTokenPda,
  orderPda,
  paymentAta,
  pointReservePda,
  pointsPda,
  vaultPda,
  vaultTokenPda,
  visitPda,
} from "@shared/pda";
import { calcSplit } from "@shared/settlement";
import { buildPayTransaction } from "@shared/tx";
import { ACCOUNT_SIZE, getOnchainConfig, rentFor, type Ctx, type OnchainConfig } from "./ctx";
import { nowSec } from "./db";
import { ApiError, fmtWon } from "./http";
import { decideCourse, getMerchant, getOrderRow, type OrderRow } from "./orders";
import { vaultBalance } from "./chain";

const FEE_LAMPORTS = 10_000; // 서명 2개 × 5,000

export interface PayBuildResult {
  transaction: string;
  message: string;
  on_course: boolean;
  expect_reward: boolean;
  order_record: string;
  blockhash: string;
  last_valid_block_height: number;
  message_sha256: string;
}

export function payMetadata(ctx: Ctx, orderId: string, base: string) {
  const row = getOrderRow(ctx, orderId);
  const m = getMerchant(ctx, row.merchant_id);
  return { label: m.name, icon: `${base}/icon.png` };
}

export async function buildPay(
  ctx: Ctx,
  orderId: string,
  accountStr: unknown,
  rewardZero: boolean,
  base: string,
): Promise<PayBuildResult> {
  const skip = ctx.env.demoSkipPrecheck;
  // 1. 주문
  const row = getOrderRow(ctx, orderId);
  const merchant = getMerchant(ctx, row.merchant_id);
  const merchantKey = new PublicKey(row.merchant_wallet);
  const orderRecord = orderPda(merchantKey, row.order_id)[0];

  // 2. 아직 결제되지 않았다 / 3. 만료 전이다 (DEMO_SKIP_PRECHECK면 건너뛰어 프로그램 거절을 보인다)
  //    DB만 보는 확인을 먼저 하고, 그다음에 체인을 읽는다.
  if (!skip) {
    if (row.status === "paid") throw new ApiError("ORDER_ALREADY_PAID", "이미 결제된 주문입니다", { order_id: row.order_id });
    if (nowSec() > row.expires_at) {
      throw new ApiError("ORDER_EXPIRED", "주문이 만료되었습니다. 가게에서 새 주문을 만들어 주세요", { expires_at: row.expires_at });
    }
    const existing = await ctx.connection.getAccountInfo(orderRecord, "confirmed");
    if (existing) throw new ApiError("ORDER_ALREADY_PAID", "이미 결제된 주문입니다", { order_id: row.order_id });
  }

  const cfg = await getOnchainConfig(ctx);

  // 4. account 형식 · 가게 본인 아님 · 토큰 계정 · 토큰 잔액 · SOL
  let tourist: PublicKey;
  try {
    if (typeof accountStr !== "string") throw new Error();
    tourist = new PublicKey(accountStr);
  } catch {
    throw new ApiError("INVALID_REQUEST", "지갑 주소 형식이 올바르지 않습니다", { field: "account" });
  }
  if (tourist.equals(merchantKey)) throw new ApiError("SELF_PAYMENT", "가게 본인 지갑으로는 결제할 수 없습니다");
  const touristAta = paymentAta(tourist, cfg.paymentMint);
  const [ataInfo, visitInfo, pointsInfo, walletInfo] = await ctx.connection.getMultipleAccountsInfo(
    [touristAta, visitPda(merchantKey, tourist)[0], pointsPda(tourist)[0], tourist],
    "confirmed",
  );
  if (!ataInfo) throw new ApiError("NO_TOKEN_ACCOUNT", "결제 토큰 계정이 없습니다", { token_account: touristAta.toBase58() });
  const tokenBal = Number(ataInfo.data.readBigUInt64LE(64));
  if (tokenBal < row.amount) {
    throw new ApiError("INSUFFICIENT_TOKEN", "결제 토큰이 부족합니다", { balance: tokenBal, amount: row.amount });
  }
  let required = FEE_LAMPORTS + (await rentFor(ctx, ACCOUNT_SIZE.orderRecord));
  if (!visitInfo) required += await rentFor(ctx, ACCOUNT_SIZE.visitRecord);
  if (!pointsInfo) required += await rentFor(ctx, ACCOUNT_SIZE.touristPoints);
  const lamports = walletInfo?.lamports ?? 0;
  if (lamports < required) {
    throw new ApiError("INSUFFICIENT_SOL", "수수료용 devnet SOL이 부족합니다", {
      required_lamports: required,
      balance_lamports: lamports,
    });
  }

  // 5. 코스 귀속
  const course = decideCourse(ctx, tourist.toBase58(), row.merchant_id);

  // 6. 보상 기대
  const split = calcSplit(row.amount, true, cfg.bps);
  const requiredAdFee = Number(split.adFee);
  let expectReward = false;
  if (course.onCourse) {
    if (rewardZero) {
      // reward=0은 금고가 모자랄 때만 받는다 (광고비 회피 방지). 이 조회는 스위치와 무관하게 한다.
      const vault = await vaultBalance(ctx, row.merchant_wallet);
      expectReward = vault >= requiredAdFee;
    } else {
      expectReward = true;
      if (!skip) {
        const vault = await vaultBalance(ctx, row.merchant_wallet);
        if (vault < requiredAdFee) {
          const noRewardHttp = `${base}/api/pay/${row.order_id}?reward=0`;
          throw new ApiError("REWARD_UNAVAILABLE", "광고 예산이 부족해 보상이 없습니다. 보상 없이 결제할 수 있습니다", {
            required_ad_fee: requiredAdFee,
            vault_balance: vault,
            no_reward_url: `solana:${encodeURIComponent(noRewardHttp)}`,
            no_reward_web_url: `${base}/tourist/pay/${row.order_id}`,
          });
        }
      }
    }
  }

  // 7. 거래 조립 → 직렬화해 되읽기 → 공동 서명 → 기록
  const { blockhash, lastValidBlockHeight } = await ctx.connection.getLatestBlockhash("confirmed");
  const built = await buildPayTransaction(
    {
      program: ctx.program,
      orderId: BigInt(row.order_id),
      amount: BigInt(row.amount),
      expiresAt: row.expires_at,
      onCourse: course.onCourse,
      expectReward,
      tourist,
      merchant: merchantKey,
      merchantReceiveToken: new PublicKey(row.receive_token_account),
      creator: new PublicKey(course.creatorWallet),
      config: cfg,
    },
    blockhash,
  );
  const tx = Transaction.from(built.serialize({ requireAllSignatures: false, verifySignatures: false }));
  assertInvariants(ctx, tx, row, tourist, course, expectReward, cfg);
  tx.partialSign(ctx.platform);
  const messageBytes = tx.serializeMessage();
  const sha = createHash("sha256").update(messageBytes).digest("hex");
  ctx.db
    .prepare(
      `INSERT INTO order_attestations (order_id, tourist_wallet, course_id, creator_wallet, on_course, expect_reward, blockhash, message_sha256, signed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.order_id,
      tourist.toBase58(),
      course.onCourse ? course.courseId : null,
      course.creatorWallet,
      course.onCourse ? 1 : 0,
      expectReward ? 1 : 0,
      blockhash,
      sha,
      nowSec(),
    );

  const pts = Number(split.pointShare);
  const suffix = !course.onCourse ? "코스 밖 결제: 보상 없음" : expectReward ? `예상 적립 포인트 ${pts.toLocaleString("ko-KR")}` : "보상 없음";
  const message = `${merchant.name} ${fmtWon(row.amount)} · ${suffix}`.slice(0, 80);
  return {
    transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
    message,
    on_course: course.onCourse,
    expect_reward: expectReward,
    order_record: orderRecord.toBase58(),
    blockhash,
    last_valid_block_height: lastValidBlockHeight,
    message_sha256: sha,
  };
}

/**
 * 서명 직전 불변식 (solana_pay §5, ADR-015 #3). 어긋나면 서명하지 않는다.
 * 거래의 명령 데이터를 IDL로 다시 풀고, pay의 18개 계정을 서버가 독립적으로 계산한 기대값과 모두 대조한다.
 */
export function assertInvariants(
  ctx: Ctx,
  tx: Transaction,
  row: Pick<OrderRow, "order_id" | "amount" | "expires_at" | "merchant_wallet" | "receive_token_account" | "payment_mint">,
  tourist: PublicKey,
  course: { onCourse: boolean; creatorWallet: string },
  expectReward: boolean,
  cfg: OnchainConfig,
): void {
  const fail = (why: string): never => {
    throw new ApiError("INTERNAL", `공동 서명 불변식 위반: ${why}`);
  };
  if (tx.instructions.length !== 1) fail("명령 수");
  const ix = tx.instructions[0];
  if (!ix.programId.equals(ctx.program.programId)) fail("프로그램");
  if (!tx.feePayer?.equals(tourist)) fail("fee payer");
  // BorshInstructionCoder.decode (타입 선언의 InstructionCoder에는 빠져 있다)
  const coder = ctx.program.coder.instruction as unknown as { decode(data: Buffer): unknown };
  const decoded = coder.decode(ix.data) as {
    name: string;
    data: { orderId: { toString(): string }; amount: { toString(): string }; expiresAt: { toString(): string }; onCourse: boolean; expectReward: boolean };
  } | null;
  if (!decoded || decoded.name !== "pay") fail("명령 종류");
  const d = decoded!.data;
  if (d.orderId.toString() !== row.order_id) fail("order_id");
  if (d.amount.toString() !== String(row.amount)) fail("amount");
  if (d.expiresAt.toString() !== String(row.expires_at)) fail("expires_at");
  if (d.onCourse !== course.onCourse || d.expectReward !== expectReward) fail("보상 플래그");
  if (expectReward && !course.onCourse) fail("expect_reward인데 코스 밖");
  // 결제 민트: 주문 행(주문 만들 때 저장) = 배치 파일(서버 시작 때 PDA 검증) = 체인 Config
  const mint = ctx.mint;
  if (row.payment_mint !== mint.toBase58()) fail("주문의 payment_mint가 배치 파일 민트와 다름");
  if (!cfg.paymentMint.equals(mint)) fail("체인 Config의 payment_mint가 배치 파일 민트와 다름");

  // 계정 18개 (IDL pay 순서) — 서버가 따로 계산한 기대값과 하나씩 비교한다.
  const merchant = new PublicKey(row.merchant_wallet);
  const creator = new PublicKey(course.creatorWallet);
  if (!new PublicKey(row.receive_token_account).equals(paymentAta(merchant, mint))) fail("수취 계정이 가게 ATA가 아님");
  if (!cfg.pointReserveToken.equals(pointReservePda()[0])) fail("Config의 point_reserve_token");
  if (!cfg.platformToken.equals(paymentAta(ctx.platform.publicKey, mint))) fail("Config의 platform_token");
  const expected: [string, PublicKey][] = [
    ["tourist", tourist],
    ["platform_signer", ctx.platform.publicKey],
    ["config", configPda()[0]],
    ["merchant", merchant],
    ["merchant_vault", vaultPda(merchant)[0]],
    ["vault_token", vaultTokenPda(merchant)[0]],
    ["tourist_token", paymentAta(tourist, mint)],
    ["merchant_receive_token", new PublicKey(row.receive_token_account)],
    ["payment_mint", mint],
    ["creator_escrow", creatorPda(creator)[0]],
    ["creator_token", creatorTokenPda(creator)[0]],
    ["point_reserve_token", pointReservePda()[0]],
    ["platform_token", paymentAta(ctx.platform.publicKey, mint)],
    ["tourist_points", pointsPda(tourist)[0]],
    ["visit_record", visitPda(merchant, tourist)[0]],
    ["order_record", orderPda(merchant, row.order_id)[0]],
    ["token_program", TOKEN_2022_PROGRAM_ID],
    ["system_program", SYSTEM_PROGRAM_ID],
  ];
  if (ix.keys.length !== expected.length) fail("계정 수");
  expected.forEach(([name, key], i) => {
    if (!ix.keys[i].pubkey.equals(key)) fail(name);
  });
  // 서명자는 관광객·플랫폼 둘뿐
  const signers = ix.keys.filter((a) => a.isSigner).map((a) => a.pubkey.toBase58());
  if (signers.length !== 2 || signers[0] !== tourist.toBase58() || signers[1] !== ctx.platform.publicKey.toBase58()) fail("서명자");
  if (tourist.toBase58() === row.merchant_wallet) fail("가게 본인");
  if (course.onCourse && tourist.toBase58() === course.creatorWallet) fail("제작자 본인");
}
