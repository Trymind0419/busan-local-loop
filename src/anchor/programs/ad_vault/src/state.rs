use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub authority: Pubkey,
    pub payment_mint: Pubkey,
    pub platform_token: Pubkey,
    pub point_reserve_token: Pubkey,
    pub ad_fee_bps: u16,
    pub creator_bps: u16,
    pub point_bps: u16,
    pub bump: u8,
    pub point_reserve_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct MerchantVault {
    pub merchant: Pubkey,
    pub total_deposited: u64,
    pub total_withdrawn: u64,
    pub total_ad_fee: u64,
    pub reward_sales: u64,
    pub payments: u64,
    pub reward_payments: u64,
    pub new_visitors: u64,
    pub repeat_payments: u64,
    pub bump: u8,
    pub token_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct VisitRecord {
    pub merchant: Pubkey,
    pub tourist: Pubkey,
    pub paid_count: u32,
    pub first_paid_at: i64,
    pub last_paid_at: i64,
    pub last_order_id: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct OrderRecord {
    pub merchant: Pubkey,
    pub order_id: u64,
    pub tourist: Pubkey,
    pub creator: Pubkey,
    pub amount: u64,
    pub ad_fee: u64,
    pub creator_share: u64,
    pub point_share: u64,
    pub platform_share: u64,
    pub expires_at: i64,
    pub paid_at: i64,
    pub visit_seq: u32,
    pub on_course: bool,
    pub rewarded: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct TouristPoints {
    pub tourist: Pubkey,
    pub balance: u64,
    pub earn_count: u32,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CreatorEscrow {
    pub creator: Pubkey,
    pub pending_amount: u64,
    pub reward_payments: u64,
    pub bump: u8,
    pub token_bump: u8,
}

#[cfg(test)]
mod tests {
    use super::*;

    // 필드를 실수로 바꾸면 빌드(테스트)가 깨지게 고정한다 (onchain_program §2).
    const _: () = assert!(8 + Config::INIT_SPACE == 144);
    const _: () = assert!(8 + MerchantVault::INIT_SPACE == 106);
    const _: () = assert!(8 + VisitRecord::INIT_SPACE == 101);
    const _: () = assert!(8 + OrderRecord::INIT_SPACE == 175);
    const _: () = assert!(8 + TouristPoints::INIT_SPACE == 53);
    const _: () = assert!(8 + CreatorEscrow::INIT_SPACE == 58);

    #[test]
    fn account_sizes() {
        assert_eq!(8 + Config::INIT_SPACE, 144);
        assert_eq!(8 + MerchantVault::INIT_SPACE, 106);
        assert_eq!(8 + VisitRecord::INIT_SPACE, 101);
        assert_eq!(8 + OrderRecord::INIT_SPACE, 175);
        assert_eq!(8 + TouristPoints::INIT_SPACE, 53);
        assert_eq!(8 + CreatorEscrow::INIT_SPACE, 58);
    }
}
