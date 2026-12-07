//! 금액 계산 (onchain_program §4). 순수 함수 — 모든 곱셈은 u128, 나눗셈은 내림.
use crate::{constants::BPS_DENOM, error::ErrorCode};
use anchor_lang::prelude::*;

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub struct Split {
    pub ad_fee: u64,
    pub creator_share: u64,
    pub point_share: u64,
    pub platform_share: u64,
}

fn mul_bps(value: u64, bps: u16) -> Result<u64> {
    let r = (value as u128) * (bps as u128) / (BPS_DENOM as u128);
    u64::try_from(r).map_err(|_| error!(ErrorCode::MathOverflow))
}

pub fn calc_split(
    amount: u64,
    rewarded: bool,
    ad_fee_bps: u16,
    creator_bps: u16,
    point_bps: u16,
) -> Result<Split> {
    if !rewarded {
        return Ok(Split { ad_fee: 0, creator_share: 0, point_share: 0, platform_share: 0 });
    }
    let ad_fee = mul_bps(amount, ad_fee_bps)?;
    let creator_share = mul_bps(ad_fee, creator_bps)?;
    let point_share = mul_bps(ad_fee, point_bps)?;
    let platform_share = ad_fee
        .checked_sub(creator_share)
        .and_then(|v| v.checked_sub(point_share))
        .ok_or(error!(ErrorCode::MathOverflow))?;
    Ok(Split { ad_fee, creator_share, point_share, platform_share })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(amount: u64) -> Split {
        calc_split(amount, true, 1_000, 4_000, 2_000).unwrap()
    }
    fn t(ad_fee: u64, c: u64, p: u64, f: u64) -> Split {
        Split { ad_fee, creator_share: c, point_share: p, platform_share: f }
    }

    #[test]
    fn table_rows() {
        assert_eq!(s(30_000), t(3_000, 1_200, 600, 1_200));
        assert_eq!(s(5_000), t(500, 200, 100, 200));
        assert_eq!(s(12_345), t(1_234, 493, 246, 495));
        assert_eq!(s(50_000), t(5_000, 2_000, 1_000, 2_000)); // 상한 없음
        assert_eq!(s(100_000), t(10_000, 4_000, 2_000, 4_000));
        assert_eq!(s(9), t(0, 0, 0, 0));
    }

    #[test]
    fn not_rewarded_is_zero() {
        assert_eq!(calc_split(30_000, false, 1_000, 4_000, 2_000).unwrap(), t(0, 0, 0, 0));
    }

    #[test]
    fn sum_is_ad_fee() {
        for amount in [1u64, 9, 10, 99, 1_001, 12_345, 777_777, 10_000_000] {
            let r = s(amount);
            assert_eq!(r.creator_share + r.point_share + r.platform_share, r.ad_fee);
        }
    }

    #[test]
    fn u64_max_no_overflow() {
        let r = s(u64::MAX);
        assert_eq!(r.ad_fee, 1_844_674_407_370_955_161);
        assert_eq!(r.creator_share + r.point_share + r.platform_share, r.ad_fee);
    }

    #[test]
    fn overflow_with_huge_bps() {
        // 비율 65_535(655%) × u64::MAX는 u64에 담기지 않는다 → MathOverflow
        assert!(calc_split(u64::MAX, true, 65_535, 4_000, 2_000).is_err());
    }
}
