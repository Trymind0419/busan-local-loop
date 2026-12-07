use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::ErrorCode, events::Withdrawn, state::*};

#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub merchant: Signer<'info>, // 서명자가 이 금고의 가게여야 한다 (payer 아님, mut 아님)

    // 시드는 merchant.key()가 아니라 저장된 merchant_vault.merchant로 검사한다:
    // 한 필드 안에서 seeds가 has_one보다 먼저 검사되므로, 플랫폼 키 시도가 Unauthorized(6006)로 나오게 한다.
    #[account(mut, seeds = [VAULT_SEED, merchant_vault.merchant.as_ref()], bump = merchant_vault.bump,
              has_one = merchant @ ErrorCode::Unauthorized)]
    pub merchant_vault: Account<'info, MerchantVault>,

    #[account(mut, seeds = [VAULT_TOKEN_SEED, merchant_vault.merchant.as_ref()],
              bump = merchant_vault.token_bump)]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_receive_token: InterfaceAccount<'info, TokenAccount>, // 돌려받을 곳

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    require!(amount > 0, ErrorCode::InvalidAmount);
    let balance_before = ctx.accounts.vault_token.amount;
    require!(amount <= balance_before, ErrorCode::InsufficientWithdrawBalance);

    let merchant_key = ctx.accounts.merchant_vault.merchant;
    let vault_bump = [ctx.accounts.merchant_vault.bump];
    let signer_seeds: &[&[&[u8]]] = &[&[VAULT_SEED, merchant_key.as_ref(), &vault_bump]];
    token_interface::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.vault_token.to_account_info(),
                mint: ctx.accounts.payment_mint.to_account_info(),
                to: ctx.accounts.merchant_receive_token.to_account_info(),
                authority: ctx.accounts.merchant_vault.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
        ctx.accounts.payment_mint.decimals,
    )?;

    let vault = &mut ctx.accounts.merchant_vault;
    vault.total_withdrawn = vault
        .total_withdrawn
        .checked_add(amount)
        .ok_or(ErrorCode::MathOverflow)?;

    emit!(Withdrawn {
        merchant: merchant_key,
        amount,
        vault_balance_after: balance_before - amount,
    });
    Ok(())
}
