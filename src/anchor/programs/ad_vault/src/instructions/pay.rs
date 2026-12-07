use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{constants::*, error::ErrorCode, events::PaymentSettled, math::calc_split, state::*};

#[derive(Accounts)]
#[instruction(order_id: u64)] // 인자 목록의 앞부분과 위치·타입이 같아야 한다 (order_id가 첫 인자)
pub struct Pay<'info> {
    #[account(mut)]
    pub tourist: Signer<'info>, // 1

    #[account(address = config.authority @ ErrorCode::InvalidPlatformSigner)]
    pub platform_signer: Signer<'info>, // 2

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>, // 3

    /// CHECK: 가게 지갑 주소만 쓴다 (서명·데이터 읽기 없음). merchant_vault의 seeds와 has_one이 묶는다.
    pub merchant: UncheckedAccount<'info>, // 4

    #[account(mut, seeds = [VAULT_SEED, merchant.key().as_ref()], bump = merchant_vault.bump,
              has_one = merchant)]
    pub merchant_vault: Box<Account<'info, MerchantVault>>, // 5

    #[account(mut, seeds = [VAULT_TOKEN_SEED, merchant.key().as_ref()], bump = merchant_vault.token_bump)]
    pub vault_token: Box<InterfaceAccount<'info, TokenAccount>>, // 6

    #[account(mut, token::mint = payment_mint, token::authority = tourist)]
    pub tourist_token: Box<InterfaceAccount<'info, TokenAccount>>, // 7

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_receive_token: Box<InterfaceAccount<'info, TokenAccount>>, // 8

    #[account(address = config.payment_mint)]
    pub payment_mint: Box<InterfaceAccount<'info, Mint>>, // 9

    #[account(mut, seeds = [CREATOR_SEED, creator_escrow.creator.as_ref()], bump = creator_escrow.bump)]
    pub creator_escrow: Box<Account<'info, CreatorEscrow>>, // 10

    #[account(mut, seeds = [CREATOR_TOKEN_SEED, creator_escrow.creator.as_ref()],
              bump = creator_escrow.token_bump)]
    pub creator_token: Box<InterfaceAccount<'info, TokenAccount>>, // 11

    #[account(mut, address = config.point_reserve_token)]
    pub point_reserve_token: Box<InterfaceAccount<'info, TokenAccount>>, // 12

    #[account(mut, address = config.platform_token)]
    pub platform_token: Box<InterfaceAccount<'info, TokenAccount>>, // 13

    #[account(init_if_needed, payer = tourist, space = 8 + TouristPoints::INIT_SPACE,
              seeds = [POINTS_SEED, tourist.key().as_ref()], bump)]
    pub tourist_points: Box<Account<'info, TouristPoints>>, // 14

    #[account(init_if_needed, payer = tourist, space = 8 + VisitRecord::INIT_SPACE,
              seeds = [VISIT_SEED, merchant.key().as_ref(), tourist.key().as_ref()], bump)]
    pub visit_record: Box<Account<'info, VisitRecord>>, // 15

    #[account(init, payer = tourist, space = 8 + OrderRecord::INIT_SPACE,
              seeds = [ORDER_SEED, merchant.key().as_ref(), order_id.to_le_bytes().as_ref()], bump)]
    pub order_record: Box<Account<'info, OrderRecord>>, // 16

    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>, // 17
    pub system_program: Program<'info, System>, // 18
}

pub fn handle_pay(
    ctx: Context<Pay>,
    order_id: u64,
    amount: u64,
    expires_at: i64,
    on_course: bool,
    expect_reward: bool,
) -> Result<()> {
    // 1. 금액
    require!(amount > 0, ErrorCode::InvalidAmount);

    // 2. 자작 결제 방어
    let tourist_key = ctx.accounts.tourist.key();
    let merchant_key = ctx.accounts.merchant.key();
    let creator_key = ctx.accounts.creator_escrow.creator;
    require!(tourist_key != merchant_key, ErrorCode::SelfPayment);
    require!(!(expect_reward && tourist_key == creator_key), ErrorCode::SelfPayment);

    // 3. 만료
    let now = Clock::get()?.unix_timestamp;
    require!(now <= expires_at, ErrorCode::OrderExpired);

    // 4. 보상 플래그
    require!(!(expect_reward && !on_course), ErrorCode::InvalidRewardFlags);

    // 5. 금액 계산
    let cfg = &ctx.accounts.config;
    let split = calc_split(amount, expect_reward, cfg.ad_fee_bps, cfg.creator_bps, cfg.point_bps)?;

    // 6. 예산 검사 (모든 이동 전에)
    let vault_balance_before = ctx.accounts.vault_token.amount;
    require!(split.ad_fee <= vault_balance_before, ErrorCode::InsufficientVaultBalance);

    // 7. 토큰 이동
    let decimals = ctx.accounts.payment_mint.decimals;
    // (1) 관광객 서명: tourist_token → merchant_receive_token
    token_interface::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.tourist_token.to_account_info(),
                mint: ctx.accounts.payment_mint.to_account_info(),
                to: ctx.accounts.merchant_receive_token.to_account_info(),
                authority: ctx.accounts.tourist.to_account_info(),
            },
        ),
        amount,
        decimals,
    )?;

    // (2) 금고 PDA 서명: 제작자 → 포인트 재원 → 플랫폼
    if split.ad_fee > 0 {
        let vault_bump = [ctx.accounts.merchant_vault.bump];
        let signer_seeds: &[&[&[u8]]] = &[&[VAULT_SEED, merchant_key.as_ref(), &vault_bump]];
        let legs = [
            (ctx.accounts.creator_token.to_account_info(), split.creator_share),
            (ctx.accounts.point_reserve_token.to_account_info(), split.point_share),
            (ctx.accounts.platform_token.to_account_info(), split.platform_share),
        ];
        for (to, share) in legs {
            if share == 0 {
                continue;
            }
            token_interface::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    TransferChecked {
                        from: ctx.accounts.vault_token.to_account_info(),
                        mint: ctx.accounts.payment_mint.to_account_info(),
                        to,
                        authority: ctx.accounts.merchant_vault.to_account_info(),
                    },
                    signer_seeds,
                ),
                share,
                decimals,
            )?;
        }
    }

    // 8. 상태 갱신 (체크드 산술)
    let visit = &mut ctx.accounts.visit_record;
    if visit.paid_count == 0 {
        visit.merchant = merchant_key;
        visit.tourist = tourist_key;
        visit.bump = ctx.bumps.visit_record;
        visit.first_paid_at = now;
    }
    visit.paid_count = visit.paid_count.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    visit.last_paid_at = now;
    visit.last_order_id = order_id;
    let visit_seq = visit.paid_count;

    let vault = &mut ctx.accounts.merchant_vault;
    vault.payments = vault.payments.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    if visit_seq == 1 {
        vault.new_visitors = vault.new_visitors.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    } else {
        vault.repeat_payments =
            vault.repeat_payments.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    }
    if split.ad_fee > 0 {
        vault.total_ad_fee =
            vault.total_ad_fee.checked_add(split.ad_fee).ok_or(ErrorCode::MathOverflow)?;
        vault.reward_sales = vault.reward_sales.checked_add(amount).ok_or(ErrorCode::MathOverflow)?;
        vault.reward_payments =
            vault.reward_payments.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    }

    let points = &mut ctx.accounts.tourist_points;
    if points.tourist == Pubkey::default() {
        points.tourist = tourist_key;
        points.bump = ctx.bumps.tourist_points;
    }
    if split.ad_fee > 0 {
        let escrow = &mut ctx.accounts.creator_escrow;
        escrow.pending_amount = escrow
            .pending_amount
            .checked_add(split.creator_share)
            .ok_or(ErrorCode::MathOverflow)?;
        escrow.reward_payments =
            escrow.reward_payments.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
        points.balance =
            points.balance.checked_add(split.point_share).ok_or(ErrorCode::MathOverflow)?;
        points.earn_count = points.earn_count.checked_add(1).ok_or(ErrorCode::MathOverflow)?;
    }

    let order = &mut ctx.accounts.order_record;
    order.merchant = merchant_key;
    order.order_id = order_id;
    order.tourist = tourist_key;
    order.creator = creator_key;
    order.amount = amount;
    order.ad_fee = split.ad_fee;
    order.creator_share = split.creator_share;
    order.point_share = split.point_share;
    order.platform_share = split.platform_share;
    order.expires_at = expires_at;
    order.paid_at = now;
    order.visit_seq = visit_seq;
    order.on_course = on_course;
    order.rewarded = expect_reward;
    order.bump = ctx.bumps.order_record;

    // 9. 이벤트
    emit!(PaymentSettled {
        merchant: merchant_key,
        tourist: tourist_key,
        creator: creator_key,
        order_id,
        amount,
        ad_fee: split.ad_fee,
        creator_share: split.creator_share,
        point_share: split.point_share,
        platform_share: split.platform_share,
        visit_seq,
        on_course,
        rewarded: expect_reward,
        vault_balance_after: vault_balance_before - split.ad_fee,
    });
    Ok(())
}
