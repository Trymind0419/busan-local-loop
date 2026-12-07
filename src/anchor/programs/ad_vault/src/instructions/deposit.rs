use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::ErrorCode, events::Deposited, state::*};

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>, // payer

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>, // 민트 확인용

    // has_one을 달지 않는다: init_if_needed 직후에는 저장된 merchant가 아직 0이라 첫 예치가 실패한다.
    #[account(init_if_needed, payer = merchant, space = 8 + MerchantVault::INIT_SPACE,
              seeds = [VAULT_SEED, merchant.key().as_ref()], bump)]
    pub merchant_vault: Account<'info, MerchantVault>,

    #[account(init_if_needed, payer = merchant, seeds = [VAULT_TOKEN_SEED, merchant.key().as_ref()], bump,
              token::mint = payment_mint, token::authority = merchant_vault)]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_token: InterfaceAccount<'info, TokenAccount>, // 가게의 결제 토큰 계정 (ATA)

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    require!(amount > 0, ErrorCode::InvalidAmount);

    let merchant_key = ctx.accounts.merchant.key();
    let vault = &mut ctx.accounts.merchant_vault;
    if vault.merchant == Pubkey::default() {
        vault.merchant = merchant_key;
        vault.bump = ctx.bumps.merchant_vault;
        vault.token_bump = ctx.bumps.vault_token;
    } else {
        require_keys_eq!(vault.merchant, merchant_key, ErrorCode::Unauthorized);
    }

    let balance_before = ctx.accounts.vault_token.amount;
    token_interface::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.merchant_token.to_account_info(),
                mint: ctx.accounts.payment_mint.to_account_info(),
                to: ctx.accounts.vault_token.to_account_info(),
                authority: ctx.accounts.merchant.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.payment_mint.decimals,
    )?;

    let vault = &mut ctx.accounts.merchant_vault;
    vault.total_deposited = vault
        .total_deposited
        .checked_add(amount)
        .ok_or(ErrorCode::MathOverflow)?;

    emit!(Deposited {
        merchant: merchant_key,
        amount,
        vault_balance_after: balance_before.checked_add(amount).ok_or(ErrorCode::MathOverflow)?,
    });
    Ok(())
}
