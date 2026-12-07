// 시나리오 테스트 (onchain_program §11.2) — 시연 1~6 → 별도 검증 ①~③을 §9·§9.1의 순서와 숫자 그대로.
// 실행 순서: localnet:up → program:build → program:deploy → seed:token → seed:onchain → test:scenario
// 상태가 쌓이는 테스트라 두 번 돌릴 수 없다 (Surfpool을 다시 켜고 시드부터).
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { SYSTEM_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "../../shared/constants";
import { configPda, creatorPda, creatorTokenPda, orderPda, paymentAta, pointsPda, vaultPda, vaultTokenPda, visitPda } from "../../shared/pda";
import { createAtaIdempotentInstruction, createMintInstructions, MINT_SIZE, tokenBalance } from "../../shared/token2022";
import {
  buildDepositInstruction,
  buildInitConfigInstruction,
  buildRegisterCreatorInstruction,
  buildWithdrawInstruction,
} from "../../shared/tx";
import {
  buildSigned,
  buildSignedPay,
  chainTime,
  computeUnits,
  dropSigner,
  errorLine,
  escrow,
  firstFailedProgram,
  hasAnchorError,
  hasProgramError,
  loadWorld,
  n,
  orderRecord,
  points,
  sendOk,
  sendRejected,
  snapshot,
  surfnet,
  swapAccount,
  vaultA,
  visit,
  type Snapshot,
  type World,
} from "./helpers";

let w: World;
let a: Keypair;
let t1: Keypair;
let t2: Keypair;
const log = (...x: unknown[]) => console.log("   ", ...x);

before(async () => {
  w = await loadWorld();
  a = w.keys.merchant_a;
  t1 = w.keys.tourist_1;
  t2 = w.keys.tourist_2;
});

test("전제: 가게 A 금고 없음, 지갑1 40,000, 지갑2 20,000, 가게 B 금고 50,000", async () => {
  const s = await snapshot(w);
  assert.equal(await vaultA(w), null, "가게 A 금고가 이미 있다 — Surfpool을 다시 켜고 시드부터 한다");
  assert.equal(s.merchantAToken, 100_000n);
  assert.equal(s.tourist1, 40_000n);
  assert.equal(s.tourist2, 20_000n);
  assert.equal(s.vaultTokenB, 50_000n);
  assert.equal(s.creatorToken, 0n);
  assert.equal(s.pointReserve, 0n);
});

test("시연 1: A가 100,000 예치 → 금고 100,000", async () => {
  const tx = await buildSigned(w, [await buildDepositInstruction({ program: w.program, merchant: a.publicKey, amount: 100_000n, config: w.config })], a);
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.vaultTokenA, 100_000n);
  assert.equal(s.merchantAToken, 0n);
  const v = (await vaultA(w))!;
  assert.equal(n(v.totalDeposited), 100_000n);
  assert.equal(v.merchant.toBase58(), a.publicKey.toBase58());
  assert.equal(s.vaultTokenB, 50_000n); // B는 그대로 (추천 노출은 서버 몫)
});

let o1 = 0n;
test("시연 2: 지갑1 첫 코스 결제 30,000 → 광고비 3,000 (1,200/600/1,200), 금고 97,000", async () => {
  const before = await snapshot(w);
  const { tx, orderId } = await buildSignedPay(w, { tourist: t1, amount: 30_000n, onCourse: true, expectReward: true });
  o1 = orderId;
  const sig = await sendOk(w, tx);
  const cu = await computeUnits(w, sig);
  log(`pay 소비 CU ${cu} (기본 한도 200,000의 80% = 160,000)`);
  const s = await snapshot(w);
  assert.equal(s.receiveA - before.receiveA, 30_000n); // 가게 전액
  assert.equal(s.vaultTokenA, 97_000n);
  assert.equal(s.creatorToken, 1_200n);
  assert.equal(s.pointReserve, 600n);
  assert.equal(s.platformToken - before.platformToken, 1_200n);
  assert.equal(s.tourist1, 10_000n);

  const vis = (await visit(w, t1.publicKey))!;
  assert.equal(vis.paidCount, 1);
  assert.equal(n(vis.lastOrderId), o1);
  const v = (await vaultA(w))!;
  assert.equal(n(v.newVisitors), 1n);
  assert.equal(n(v.repeatPayments), 0n);
  assert.equal(n(v.payments), 1n);
  assert.equal(n(v.rewardPayments), 1n);
  assert.equal(n(v.totalAdFee), 3_000n);
  assert.equal(n(v.rewardSales), 30_000n);
  assert.equal(n((await points(w, t1.publicKey))!.balance), 600n);
  assert.equal(n((await escrow(w)).pendingAmount), 1_200n);

  const rec = (await orderRecord(w, o1))!;
  assert.equal(n(rec.amount), 30_000n);
  assert.equal(n(rec.adFee), 3_000n);
  assert.equal(n(rec.creatorShare), 1_200n);
  assert.equal(n(rec.pointShare), 600n);
  assert.equal(n(rec.platformShare), 1_200n);
  assert.equal(rec.visitSeq, 1);
  assert.equal(rec.onCourse, true);
  assert.equal(rec.rewarded, true);
  assert.equal(rec.tourist.toBase58(), t1.publicKey.toBase58());

  // pda.ts가 계산한 주소 = 프로그램이 실제로 만든 계정 주소
  for (const addr of [
    vaultPda(a.publicKey)[0], vaultTokenPda(a.publicKey)[0], visitPda(a.publicKey, t1.publicKey)[0],
    orderPda(a.publicKey, o1)[0], pointsPda(t1.publicKey)[0], creatorPda(w.keys.creator.publicKey)[0],
    creatorTokenPda(w.keys.creator.publicKey)[0], paymentAta(t1.publicKey, w.mint),
  ]) {
    assert.ok(await w.connection.getAccountInfo(addr), `${addr.toBase58()} 계정이 없다`);
  }
});

test("시연 3-1: 같은 주문 재결제 거절 (already in use), 변화 없음", async () => {
  const before = await snapshot(w);
  const { tx } = await buildSignedPay(w, { tourist: t1, orderId: o1, amount: 30_000n, onCourse: true, expectReward: true });
  const text = await sendRejected(w, tx);
  assert.match(text, /already in use/i);
  assert.match(text, new RegExp(orderPda(a.publicKey, o1)[0].toBase58()));
  assert.deepEqual(await snapshot(w), before);
});

test("시연 3-2: 금액을 바꾼 거래는 공동 서명 검증에서 거절 (signature verification), 변화 없음", async () => {
  const before = await snapshot(w);
  const { tx } = await buildSignedPay(w, { tourist: t1, amount: 30_000n, onCourse: true, expectReward: true });
  // amount = 명령 데이터 오프셋 16(디스크리미네이터 8 + order_id 8)
  tx.instructions[0].data.writeBigUInt64LE(31_000n, 16);
  const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  const text = await sendRejected(w, Transaction.from(bytes));
  log("변조 거래 RPC 오류:", text.split("\n")[0]);
  assert.match(text, /signature verification|SignatureFailure|signature/i);
  assert.deepEqual(await snapshot(w), before);
});

test("시연 3-3: 만료 주문 거절 6001 (기다림 없이 과거 시각 + 3초 주문 5초 뒤)", async () => {
  const before = await snapshot(w);
  const now = await chainTime(w.connection);
  const past = await buildSignedPay(w, { tourist: t1, amount: 5_000n, onCourse: true, expectReward: true, expiresAt: now - 1 });
  assert.ok(hasProgramError(await sendRejected(w, past.tx), "OrderExpired"));

  const short = await buildSignedPay(w, { tourist: t1, amount: 5_000n, onCourse: true, expectReward: true, expiresAt: (await chainTime(w.connection)) + 3 });
  await new Promise((r) => setTimeout(r, 6_000));
  assert.ok(hasProgramError(await sendRejected(w, short.tx), "OrderExpired"));
  assert.deepEqual(await snapshot(w), before);
});

let o2 = 0n;
test("시연 4: 지갑1 재방문 코스 결제 5,000 → 광고비 500 (200/100/200), 금고 96,500, 누적 1,400/700/1,400", async () => {
  const before = await snapshot(w);
  const { tx, orderId } = await buildSignedPay(w, { tourist: t1, amount: 5_000n, onCourse: true, expectReward: true });
  o2 = orderId;
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.receiveA - before.receiveA, 5_000n);
  assert.equal(s.vaultTokenA, 96_500n);
  assert.equal(s.creatorToken, 1_400n);
  assert.equal(s.pointReserve, 700n);
  assert.equal(s.platformToken - before.platformToken, 200n);
  assert.equal(s.tourist1, 5_000n);
  assert.equal((await visit(w, t1.publicKey))!.paidCount, 2);
  const v = (await vaultA(w))!;
  assert.equal(n(v.newVisitors), 1n);
  assert.equal(n(v.repeatPayments), 1n);
  assert.equal(n(v.payments), 2n);
  assert.equal(n(v.totalAdFee), 3_500n);
  assert.equal(n(v.rewardSales), 35_000n);
  assert.equal(n((await points(w, t1.publicKey))!.balance), 700n);
  assert.equal(n((await escrow(w)).pendingAmount), 1_400n);
  assert.equal(n((await escrow(w)).rewardPayments), 2n);
  const rec = (await orderRecord(w, o2))!;
  assert.equal(n(rec.adFee), 500n);
  assert.equal(rec.visitSeq, 2);
  // seed_data §5 검증용 기대 잔액
  assert.equal(s.tourist1, 5_000n); // 40,000 − 30,000 − 5,000
});

test("시연 5-1: 플랫폼 키 인출 시도 → Unauthorized 6006, 금고 96,500 유지", async () => {
  const platform = w.keys.platform;
  const ix = await buildWithdrawInstruction({
    program: w.program, merchant: a.publicKey, amount: 96_500n, config: w.config,
    signer: platform.publicKey, receiveToken: paymentAta(platform.publicKey, w.mint),
  });
  const tx = await buildSigned(w, [ix], platform);
  const text = await sendRejected(w, tx);
  assert.ok(hasProgramError(text, "Unauthorized"), text);
  assert.equal((await snapshot(w)).vaultTokenA, 96_500n);
});

test("시연 5-2: 가게 A 인출 96,500 → 금고 0, A 수취 +96,500", async () => {
  const before = await snapshot(w);
  const tx = await buildSigned(w, [await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 96_500n, config: w.config })], a);
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.vaultTokenA, 0n);
  assert.equal(s.receiveA - before.receiveA, 96_500n);
  assert.equal(n((await vaultA(w))!.totalWithdrawn), 96_500n);
});

test("시연 6 (온체인): 금고 0 확인 → deposit(3,000) → 금고 3,000", async () => {
  assert.equal((await snapshot(w)).vaultTokenA, 0n);
  const tx = await buildSigned(w, [await buildDepositInstruction({ program: w.program, merchant: a.publicKey, amount: 3_000n, config: w.config })], a);
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.vaultTokenA, 3_000n);
  assert.equal(s.vaultTokenB, 50_000n);
  assert.equal(n((await vaultA(w))!.totalDeposited), 103_000n);
});

test("별도 ① 지갑2 신규 결제 10,000 → 광고비 1,000 (400/200/400), 금고 3,000 → 2,000, new_visitors 2", async () => {
  const before = await snapshot(w);
  const { tx } = await buildSignedPay(w, { tourist: t2, amount: 10_000n, onCourse: true, expectReward: true });
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.vaultTokenA, 2_000n);
  assert.equal(s.creatorToken - before.creatorToken, 400n);
  assert.equal(s.pointReserve - before.pointReserve, 200n);
  assert.equal(s.platformToken - before.platformToken, 400n);
  assert.equal(s.receiveA - before.receiveA, 10_000n);
  assert.equal((await visit(w, t2.publicKey))!.paidCount, 1);
  assert.equal(n((await vaultA(w))!.newVisitors), 2n);
  assert.equal(n((await points(w, t2.publicKey))!.balance), 200n);
});

test("별도 ② 결제 중 예산 부족: 보상 거래 6002로 전체 실패 → 같은 주문을 보상 없이 승인", async () => {
  // 지갑2가 A 주문 10,000(필요 광고비 1,000)의 보상 거래를 받은 상태
  const reward = await buildSignedPay(w, { tourist: t2, amount: 10_000n, onCourse: true, expectReward: true });
  // A가 withdraw(1,500) → 금고 500
  const wd = await buildSigned(w, [await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 1_500n, config: w.config })], a);
  await sendOk(w, wd);
  assert.equal((await snapshot(w)).vaultTokenA, 500n);

  const before = await snapshot(w);
  const text = await sendRejected(w, reward.tx);
  assert.ok(hasProgramError(text, "InsufficientVaultBalance"), text);
  assert.deepEqual(await snapshot(w), before); // 잔액 불변
  assert.equal(await orderRecord(w, reward.orderId), null); // 주문 기록도 되돌아갔다
  assert.equal((await visit(w, t2.publicKey))!.paidCount, 1);

  // 같은 order_id, expect_reward=false
  const plain = await buildSignedPay(w, { tourist: t2, orderId: reward.orderId, amount: 10_000n, onCourse: true, expectReward: false });
  await sendOk(w, plain.tx);
  const s = await snapshot(w);
  assert.equal(s.receiveA - before.receiveA, 10_000n);
  assert.equal(s.vaultTokenA, 500n); // 광고비 0
  assert.equal(s.tourist2, 0n); // 20,000 − 10,000 − 10,000
  assert.equal(s.creatorToken, before.creatorToken);
  assert.equal((await visit(w, t2.publicKey))!.paidCount, 2);
  const rec = (await orderRecord(w, reward.orderId))!;
  assert.equal(n(rec.adFee), 0n);
  assert.equal(rec.rewarded, false);
  assert.equal(rec.onCourse, true);
});

test("별도 ③ 코스 밖 결제 5,000 → 광고비 0, A +5,000, paid_count(A,지갑1) = 3", async () => {
  const before = await snapshot(w);
  const { tx } = await buildSignedPay(w, { tourist: t1, amount: 5_000n, onCourse: false, expectReward: false });
  await sendOk(w, tx);
  const s = await snapshot(w);
  assert.equal(s.receiveA - before.receiveA, 5_000n);
  assert.equal(s.vaultTokenA, 500n);
  assert.equal(s.tourist1, 0n);
  assert.equal((await visit(w, t1.publicKey))!.paidCount, 3);
});

test("끝 상태 (§9.1): 금고 500, 누적 광고비 4,500, 제작자 1,800, 플랫폼 몫 1,800, 포인트 700/200, 지갑 토큰 0", async () => {
  const s = await snapshot(w);
  const v = (await vaultA(w))!;
  assert.equal(s.vaultTokenA, 500n);
  assert.equal(n(v.totalAdFee), 4_500n);
  assert.equal(n((await escrow(w)).pendingAmount), 1_800n);
  assert.equal(s.creatorToken, 1_800n);
  assert.equal(s.pointReserve, 900n);
  assert.equal(n((await points(w, t1.publicKey))!.balance), 700n);
  assert.equal(n((await points(w, t2.publicKey))!.balance), 200n);
  assert.equal(s.tourist1, 0n);
  assert.equal(s.tourist2, 0n);
  assert.equal(n(v.payments), 5n); // 시연 2·4, 별도 ①, 별도 ②(무보상), 별도 ③
  assert.equal(n(v.newVisitors), 2n);
  assert.equal(n(v.repeatPayments), 3n);
  assert.equal(n(v.rewardPayments), 3n); // 광고비가 붙은 결제: 시연 2·4, 별도 ①
  assert.equal(n(v.payments), n(v.newVisitors) + n(v.repeatPayments)); // 불변식
  // 플랫폼 몫: 1,200 + 200 + 400 = 1,800 (금고 → 플랫폼 ATA)
  assert.equal(s.platformToken, 1_800n);
  // 포인트 합 ≤ 재원
  assert.ok(700n + 200n <= s.pointReserve);
});

// ───────────── 추가 거절 시험 (상태를 바꾸지 않는다) ─────────────

test("거절: 공동 서명자가 운영 키가 아니면 InvalidPlatformSigner 6005", async () => {
  const before = await snapshot(w);
  const fake = Keypair.generate();
  const { tx } = await buildSignedPay(w, { tourist: t2, amount: 1_000n, onCourse: false, expectReward: false, cosigner: fake, authorityOverride: fake.publicKey });
  assert.ok(hasProgramError(await sendRejected(w, tx), "InvalidPlatformSigner"));
  assert.deepEqual(await snapshot(w), before);
});

test("거절: 코스 밖인데 보상 요구 → InvalidRewardFlags 6003", async () => {
  const { tx } = await buildSignedPay(w, { tourist: t2, amount: 1_000n, onCourse: false, expectReward: true });
  // t2 토큰이 0이어도 플래그 검사가 이동보다 먼저다
  assert.ok(hasProgramError(await sendRejected(w, tx), "InvalidRewardFlags"));
});

test("거절: 금액 0 → InvalidAmount 6000", async () => {
  const { tx } = await buildSignedPay(w, { tourist: t2, amount: 0n, onCourse: false, expectReward: false });
  assert.ok(hasProgramError(await sendRejected(w, tx), "InvalidAmount"));
});

test("거절: 가게 본인 결제 (ConstraintDuplicateMutableAccount 2040 또는 SelfPayment 6004)", async () => {
  // 가게 A가 자기 가게에서 결제 (토큰 100,000에서 96,500 인출해 갖고 있다)
  const { tx } = await buildSignedPay(w, { tourist: a, amount: 1_000n, onCourse: false, expectReward: false });
  const text = await sendRejected(w, tx);
  assert.ok(/ConstraintDuplicateMutableAccount/.test(text) || hasProgramError(text, "SelfPayment") || /0x7f8/i.test(text), text);
});

test("거절: 금고 잔액보다 큰 인출 → InsufficientWithdrawBalance 6007, 금액 0 → InvalidAmount 6000", async () => {
  const over = await buildSigned(w, [await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 501n, config: w.config })], a);
  assert.ok(hasProgramError(await sendRejected(w, over), "InsufficientWithdrawBalance"));
  const zero = await buildSigned(w, [await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 0n, config: w.config })], a);
  assert.ok(hasProgramError(await sendRejected(w, zero), "InvalidAmount"));
  const dep0 = await buildSigned(w, [await buildDepositInstruction({ program: w.program, merchant: a.publicKey, amount: 0n, config: w.config })], a);
  assert.ok(hasProgramError(await sendRejected(w, dep0), "InvalidAmount"));
});

test("거절: 운영자가 아닌 키의 register_creator → Unauthorized 6006, init_config 두 번째 호출 → already in use", async () => {
  const stranger = Keypair.generate().publicKey;
  const reg = await buildSigned(w, [await buildRegisterCreatorInstruction({ program: w.program, authority: t2.publicKey, creator: stranger, paymentMint: w.mint })], t2);
  assert.ok(hasProgramError(await sendRejected(w, reg), "Unauthorized"));

  const again = await buildSigned(w, [
    await buildInitConfigInstruction({
      program: w.program, authority: w.keys.platform.publicKey, paymentMint: w.mint,
      platformToken: w.config.platformToken, adFeeBps: 1000, creatorBps: 4000, pointBps: 2000,
      pointReserveToken: w.config.pointReserveToken,
    }),
  ], w.keys.platform);
  assert.match(await sendRejected(w, again), /already in use/i);
});

// ───────────── 소스만 보고 적었던 오류의 실측 (§5.1 "소스", §11.4 #4) ─────────────
// 기대값은 §5.1 표. 계정 이름까지 맞춰 "어느 자리에서 막혔는지"도 확인한다.

const TOKEN_2022 = TOKEN_2022_PROGRAM_ID.toBase58();
const SYSTEM = SYSTEM_PROGRAM_ID.toBase58();
const CUSTOM_1 = /"Custom":1\b|custom program error: 0x1\b/;

test("오류 실측: 서명 누락 → AccountNotSigner 3010 (가게 서명 없는 인출, 공동 서명 없는 결제)", async () => {
  const before = await snapshot(w);
  const ix = await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 1n, config: w.config });
  dropSigner(ix, a.publicKey);
  const text = await sendRejected(w, await buildSigned(w, [ix], w.keys.platform));
  log(errorLine(text));
  assert.ok(hasAnchorError(text, "AccountNotSigner", 3010, "merchant"), text);

  // 공동 서명을 빼고 관광객만 서명해도 주문 약속을 건너뛸 수 없다
  const { tx } = await buildSignedPay(w, {
    tourist: t1, amount: 1_000n, onCourse: false, expectReward: false,
    noCosign: true, mutate: (p) => dropSigner(p, w.config.authority),
  });
  const text2 = await sendRejected(w, tx);
  log(errorLine(text2));
  assert.ok(hasAnchorError(text2, "AccountNotSigner", 3010, "platform_signer"), text2);
  assert.deepEqual(await snapshot(w), before);
});

test("오류 실측: 없는 계정 → AccountNotInitialized 3012 (금고 없는 가게, 등록 안 된 제작자)", async () => {
  const { tx } = await buildSignedPay(w, {
    tourist: t1, merchant: Keypair.generate().publicKey, amount: 1_000n, onCourse: false, expectReward: false,
  });
  const text = await sendRejected(w, tx);
  log(errorLine(text));
  assert.ok(hasAnchorError(text, "AccountNotInitialized", 3012, "merchant_vault"), text);

  const { tx: tx2 } = await buildSignedPay(w, {
    tourist: t1, creator: Keypair.generate().publicKey, amount: 1_000n, onCourse: true, expectReward: true,
  });
  const text2 = await sendRejected(w, tx2);
  log(errorLine(text2));
  assert.ok(hasAnchorError(text2, "AccountNotInitialized", 3012, "creator_escrow"), text2);
});

test("오류 실측: PDA 바꿔치기 → ConstraintSeeds 2006 (다른 가게의 vault_token, 다른 지갑의 visit_record)", async () => {
  const before = await snapshot(w);
  const b = w.keys.merchant_b.publicKey;
  const { tx } = await buildSignedPay(w, {
    tourist: t1, amount: 1_000n, onCourse: false, expectReward: false,
    mutate: (ix) => swapAccount(ix, vaultTokenPda(a.publicKey)[0], vaultTokenPda(b)[0]),
  });
  const text = await sendRejected(w, tx);
  log(errorLine(text));
  assert.ok(hasAnchorError(text, "ConstraintSeeds", 2006, "vault_token"), text);

  // 지갑2의 방문 기록(별도 ①에서 생김)을 지갑1 결제에 끼워 넣기
  const { tx: tx2 } = await buildSignedPay(w, {
    tourist: t1, amount: 1_000n, onCourse: true, expectReward: false,
    mutate: (ix) => swapAccount(ix, visitPda(a.publicKey, t1.publicKey)[0], visitPda(a.publicKey, t2.publicKey)[0]),
  });
  const text2 = await sendRejected(w, tx2);
  log(errorLine(text2));
  assert.ok(hasAnchorError(text2, "ConstraintSeeds", 2006, "visit_record"), text2);
  assert.deepEqual(await snapshot(w), before);
});

test("오류 실측: declare_id!와 다른 주소에 올린 같은 프로그램 → DeclaredProgramIdMismatch 4100", async () => {
  const clone = Keypair.generate().publicKey;
  await surfnet(w, "surfnet_cloneProgramAccount", [w.program.programId.toBase58(), clone.toBase58()]);
  const ix = await buildWithdrawInstruction({ program: w.program, merchant: a.publicKey, amount: 1n, config: w.config });
  ix.programId = clone;
  const text = await sendRejected(w, await buildSigned(w, [ix], a));
  log(errorLine(text));
  assert.ok(hasAnchorError(text, "DeclaredProgramIdMismatch", 4100), text);
  assert.equal(firstFailedProgram(text), clone.toBase58(), text);
});

test("오류 실측: 토큰 부족 → Token-2022 Custom(1) insufficient funds (결제, 예치), 변화 없음", async () => {
  const before = await snapshot(w);
  const t2Bal = await tokenBalance(w.connection, paymentAta(t2.publicKey, w.mint));
  const { tx } = await buildSignedPay(w, { tourist: t2, amount: t2Bal + 1n, onCourse: false, expectReward: false });
  const text = await sendRejected(w, tx);
  log(errorLine(text));
  assert.equal(firstFailedProgram(text), TOKEN_2022, text);
  assert.match(text, /insufficient funds/i);
  assert.match(text, CUSTOM_1);

  const b = w.keys.merchant_b;
  const bBal = await tokenBalance(w.connection, paymentAta(b.publicKey, w.mint));
  const dep = await buildSigned(w, [await buildDepositInstruction({ program: w.program, merchant: b.publicKey, amount: bBal + 1n, config: w.config })], b);
  const text2 = await sendRejected(w, dep);
  log(errorLine(text2));
  assert.equal(firstFailedProgram(text2), TOKEN_2022, text2);
  assert.match(text2, /insufficient funds/i);
  assert.match(text2, CUSTOM_1);
  assert.deepEqual(await snapshot(w), before);
});

test("오류 실측: 계정 Rent를 낼 SOL 부족 → 시스템 프로그램 Custom(1) insufficient lamports", async () => {
  // 새 지갑: 수수료는 낼 수 있지만(Rent 면제 최소 + 2만) 첫 PDA(tourist_points)의 Rent는 못 낸다
  const poor = Keypair.generate();
  const p = w.keys.platform;
  const lamports = (await w.connection.getMinimumBalanceForRentExemption(0)) + 20_000;
  await sendOk(w, await buildSigned(w, [
    SystemProgram.transfer({ fromPubkey: p.publicKey, toPubkey: poor.publicKey, lamports }),
    createAtaIdempotentInstruction({ payer: p.publicKey, owner: poor.publicKey, mint: w.mint }),
  ], p));
  const { tx } = await buildSignedPay(w, { tourist: poor, amount: 1n, onCourse: false, expectReward: false });
  const text = await sendRejected(w, tx);
  log(errorLine(text));
  assert.equal(firstFailedProgram(text), SYSTEM, text);
  assert.match(text, /insufficient lamports/i);
  assert.match(text, CUSTOM_1);
});

// 마지막에 둔다: Config·포인트 재원을 Surfpool 치트코드로 잠깐 지웠다가 같은 바이트로 되살린다.
// (init_config는 init 계정이 먼저 만들어지므로, Config가 있으면 2003 전에 already in use가 난다)
test("오류 실측 (마지막): decimals가 0이 아닌 민트로 init_config → ConstraintRaw 2003", async () => {
  const p = w.keys.platform;
  const mint2 = Keypair.generate();
  const rent = await w.connection.getMinimumBalanceForRentExemption(MINT_SIZE);
  await sendOk(w, await buildSigned(w, createMintInstructions({
    payer: p.publicKey, mint: mint2.publicKey, decimals: 2, mintAuthority: p.publicKey, lamports: rent,
  }), p, [mint2]));

  const targets = [configPda()[0], w.config.pointReserveToken];
  const saved = await Promise.all(targets.map((k) => w.connection.getAccountInfo(k, "confirmed")));
  saved.forEach((s, i) => assert.ok(s, `${targets[i].toBase58()} 없음`));
  try {
    for (const k of targets) await surfnet(w, "surfnet_setAccount", [k.toBase58(), { lamports: 0, data: "" }]);
    const ix = await buildInitConfigInstruction({
      program: w.program, authority: p.publicKey, paymentMint: mint2.publicKey,
      platformToken: w.config.platformToken, adFeeBps: 1000, creatorBps: 4000, pointBps: 2000,
      pointReserveToken: w.config.pointReserveToken,
    });
    const text = await sendRejected(w, await buildSigned(w, [ix], p));
    log(errorLine(text));
    assert.ok(hasAnchorError(text, "ConstraintRaw", 2003, "payment_mint"), text);
  } finally {
    for (const [i, k] of targets.entries()) {
      const s = saved[i]!;
      await surfnet(w, "surfnet_setAccount", [k.toBase58(), {
        lamports: s.lamports, data: s.data.toString("hex"), owner: s.owner.toBase58(), executable: s.executable,
      }]);
    }
  }
  const restored = await Promise.all(targets.map((k) => w.connection.getAccountInfo(k, "confirmed")));
  restored.forEach((r, i) => {
    assert.ok(r && r.data.equals(saved[i]!.data) && r.lamports === saved[i]!.lamports && r.owner.equals(saved[i]!.owner),
      `${targets[i].toBase58()} 되살리기 실패`);
  });
});
