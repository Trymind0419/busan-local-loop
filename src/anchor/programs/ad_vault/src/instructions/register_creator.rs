use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{constants::*, error::ErrorCode, state::*};

#[derive(Accounts)]
pub struct RegisterCreator<'info> {
    #[account(mut)]
    pub authority: Signer<'info>, // payer. Rent 부담

    #[account(seeds = [CONFIG_SEED], bump = config.bump,
              has_one = authority @ ErrorCode::Unauthorized)] // 운영자가 아니면 6006
    pub config: Account<'info, Config>,

    /// CHECK: 제작자 지갑 주소만 쓴다 (서명·데이터 읽기 없음). PDA 시드로만 쓰인다.
    pub creator: UncheckedAccount<'info>,

    #[account(init, payer = authority, space = 8 + CreatorEscrow::INIT_SPACE,
              seeds = [CREATOR_SEED, creator.key().as_ref()], bump)]
    pub creator_escrow: Account<'info, CreatorEscrow>,

    #[account(init, payer = authority, seeds = [CREATOR_TOKEN_SEED, creator.key().as_ref()], bump,
              token::mint = payment_mint, token::authority = creator_escrow)]
    pub creator_token: InterfaceAccount<'info, TokenAccount>,

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_register_creator(ctx: Context<RegisterCreator>) -> Result<()> {
    let escrow = &mut ctx.accounts.creator_escrow;
    escrow.creator = ctx.accounts.creator.key();
    escrow.pending_amount = 0;
    escrow.reward_payments = 0;
    escrow.bump = ctx.bumps.creator_escrow;
    escrow.token_bump = ctx.bumps.creator_token;
    Ok(())
}
