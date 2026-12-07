// 금액 계산 (onchain_program §4) — programs/ad_vault/src/math.rs와 같은 식. 정수 내림만 쓴다 (부동소수점 금지).
import { AD_FEE_BPS, BPS_DENOM, CREATOR_BPS, POINT_BPS } from "./constants";

export interface Bps {
  adFeeBps: number;
  creatorBps: number;
  pointBps: number;
}

export interface Split {
  adFee: bigint;
  creatorShare: bigint;
  pointShare: bigint;
  platformShare: bigint;
}

export const DEFAULT_BPS: Bps = { adFeeBps: AD_FEE_BPS, creatorBps: CREATOR_BPS, pointBps: POINT_BPS };

const U64_MAX = 0xffff_ffff_ffff_ffffn;

function mulBps(value: bigint, bps: number): bigint {
  const r = (value * BigInt(bps)) / BigInt(BPS_DENOM);
  if (r > U64_MAX) throw new RangeError("MathOverflow");
  return r;
}

/** 결제액·보상 여부 → 광고비와 40/20/40 배분. `rewarded == false`면 모두 0. */
export function calcSplit(amount: bigint | number, rewarded: boolean, bps: Bps = DEFAULT_BPS): Split {
  const a = BigInt(amount);
  if (!rewarded) return { adFee: 0n, creatorShare: 0n, pointShare: 0n, platformShare: 0n };
  const adFee = mulBps(a, bps.adFeeBps);
  const creatorShare = mulBps(adFee, bps.creatorBps);
  const pointShare = mulBps(adFee, bps.pointBps);
  return { adFee, creatorShare, pointShare, platformShare: adFee - creatorShare - pointShare };
}
