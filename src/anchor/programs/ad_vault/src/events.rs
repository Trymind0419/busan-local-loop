use anchor_lang::prelude::*;

#[event]
pub struct PaymentSettled {
    pub merchant: Pubkey,
    pub tourist: Pubkey,
    pub creator: Pubkey,
    pub order_id: u64,
    pub amount: u64,
    pub ad_fee: u64,
    pub creator_share: u64,
    pub point_share: u64,
    pub platform_share: u64,
    pub visit_seq: u32,
    pub on_course: bool,
    pub rewarded: bool,
    pub vault_balance_after: u64,
}

#[event]
pub struct Deposited {
    pub merchant: Pubkey,
    pub amount: u64,
    pub vault_balance_after: u64,
}

#[event]
pub struct Withdrawn {
    pub merchant: Pubkey,
    pub amount: u64,
    pub vault_balance_after: u64,
}
