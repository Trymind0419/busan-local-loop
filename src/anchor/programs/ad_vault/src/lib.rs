pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA");

#[program]
pub mod ad_vault {
    use super::*;

    pub fn init_config(
        ctx: Context<InitConfig>,
        ad_fee_bps: u16,
        creator_bps: u16,
        point_bps: u16,
    ) -> Result<()> {
        instructions::init_config::handle_init_config(ctx, ad_fee_bps, creator_bps, point_bps)
    }

    pub fn register_creator(ctx: Context<RegisterCreator>) -> Result<()> {
        instructions::register_creator::handle_register_creator(ctx)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        instructions::deposit::handle_deposit(ctx, amount)
    }

    pub fn pay(
        ctx: Context<Pay>,
        order_id: u64,
        amount: u64,
        expires_at: i64,
        on_course: bool,
        expect_reward: bool,
    ) -> Result<()> {
        instructions::pay::handle_pay(ctx, order_id, amount, expires_at, on_course, expect_reward)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        instructions::withdraw::handle_withdraw(ctx, amount)
    }
}
