use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::ErrorCode, state::*};

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub authority: Signer<'info>, // payer. Rent 부담

    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,

    #[account(constraint = payment_mint.decimals == 0)] // 실패: ConstraintRaw 2003
    pub payment_mint: InterfaceAccount<'info, Mint>,

    #[account(token::mint = payment_mint, token::authority = authority)]
    pub platform_token: InterfaceAccount<'info, TokenAccount>, // 운영자 지갑의 ATA. 클라이언트가 미리 만든다

    #[account(init, payer = authority, seeds = [POINT_RESERVE_SEED], bump,
              token::mint = payment_mint, token::authority = config)]
    pub point_reserve_token: InterfaceAccount<'info, TokenAccount>,

    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_init_config(
    ctx: Context<InitConfig>,
    ad_fee_bps: u16,
    creator_bps: u16,
    point_bps: u16,
) -> Result<()> {
    require!(ad_fee_bps <= 10_000, ErrorCode::InvalidBps);
    require!(creator_bps as u32 + point_bps as u32 <= 10_000, ErrorCode::InvalidBps);

    let config = &mut ctx.accounts.config;
    config.authority = ctx.accounts.authority.key();
    config.payment_mint = ctx.accounts.payment_mint.key();
    config.platform_token = ctx.accounts.platform_token.key();
    config.point_reserve_token = ctx.accounts.point_reserve_token.key();
    config.ad_fee_bps = ad_fee_bps;
    config.creator_bps = creator_bps;
    config.point_bps = point_bps;
    config.bump = ctx.bumps.config;
    config.point_reserve_bump = ctx.bumps.point_reserve_token;
    Ok(())
}
