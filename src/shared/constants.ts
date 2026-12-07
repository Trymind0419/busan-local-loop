// 온·오프체인 공용 상수 (onchain_program §10.2). 브라우저에서도 쓰므로 fs를 쓰지 않는다.
import { PublicKey } from "@solana/web3.js";
import idl from "./idl/ad_vault.json" with { type: "json" };

/** 프로그램 주소의 원본은 IDL의 address다. */
export const PROGRAM_ID = new PublicKey((idl as { address: string }).address);

/** 결제 토큰·ATA 계산에는 항상 이 값을 쓴다 (구 Token 프로그램 ID를 쓰면 ATA 주소가 달라진다). */
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
export const SYSTEM_PROGRAM_ID = new PublicKey("11111111111111111111111111111111");

export const PAYMENT_DECIMALS = 0;

// 화면 미리보기용. 실제 값은 온체인 Config다.
export const BPS_DENOM = 10_000;
export const AD_FEE_BPS = 1_000;
export const CREATOR_BPS = 4_000;
export const POINT_BPS = 2_000;

/** 추천 최소 잔액 `[잠정]` — 서버 설정값이고 .env(MIN_RECOMMEND_BALANCE)가 덮어쓸 수 있다. */
export const MIN_RECOMMEND_BALANCE = 3_000;
export const ORDER_TTL_DEFAULT = 300;
export const ORDER_TTL_TEST = 3;
export const ORDER_AMOUNT_MIN = 1_000;
export const ORDER_AMOUNT_MAX = 10_000_000;

/** §2.1 시드 — programs/ad_vault/src/constants.rs와 글자 하나까지 같다. */
export const SEEDS = {
  config: "config",
  vault: "vault",
  vault_token: "vault_token",
  visit: "visit",
  order: "order",
  points: "points",
  creator: "creator",
  creator_token: "creator_token",
  point_reserve: "point_reserve",
} as const;

/** §5 — 선언 순서 그대로(6000~6009). 순서를 바꾸지 않는다. */
export const ERROR_CODES = {
  6000: "InvalidAmount",
  6001: "OrderExpired",
  6002: "InsufficientVaultBalance",
  6003: "InvalidRewardFlags",
  6004: "SelfPayment",
  6005: "InvalidPlatformSigner",
  6006: "Unauthorized",
  6007: "InsufficientWithdrawBalance",
  6008: "InvalidBps",
  6009: "MathOverflow",
} as const;

export const ERROR_NAME_TO_CODE: Record<string, number> = Object.fromEntries(
  Object.entries(ERROR_CODES).map(([code, name]) => [name, Number(code)]),
);

/** §3.4 계정 이름 18개 — IDL의 계정 순서이자 명령의 계정 인덱스 순서. */
export const PAY_ACCOUNT_ORDER = [
  "tourist",
  "platform_signer",
  "config",
  "merchant",
  "merchant_vault",
  "vault_token",
  "tourist_token",
  "merchant_receive_token",
  "payment_mint",
  "creator_escrow",
  "creator_token",
  "point_reserve_token",
  "platform_token",
  "tourist_points",
  "visit_record",
  "order_record",
  "token_program",
  "system_program",
] as const;

/** §8.0 시드 목표값. 토큰은 결제 토큰 최소 단위(소수점 0), SOL은 최소 잔액. */
export const SEED_TARGETS = {
  platform: { token: 0, sol: 2.5 },
  merchant_a: { token: 100_000, sol: 0.02 },
  merchant_b: { token: 50_000, sol: 0.02 },
  tourist_1: { token: 40_000, sol: 0.05 },
  tourist_2: { token: 20_000, sol: 0.05 },
  creator: { token: 0, sol: 0 },
} as const;

/** 가게 B 금고에 예치해 둘 금액 (seed:onchain). */
export const MERCHANT_B_VAULT_TARGET = 50_000;
