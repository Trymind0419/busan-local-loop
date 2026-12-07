use anchor_lang::prelude::*;

// 6000부터 선언 순서대로. 순서를 바꾸지 않는다 (서버·테스트가 코드로 매핑).
#[error_code]
pub enum ErrorCode {
    #[msg("금액이 0입니다")]
    InvalidAmount, // 6000
    #[msg("만료된 주문입니다")]
    OrderExpired, // 6001
    #[msg("금고 잔액이 필요 광고비보다 적습니다 — 광고 예산 부족, 보상 없음")]
    InsufficientVaultBalance, // 6002
    #[msg("보상 플래그 조합이 올바르지 않습니다")]
    InvalidRewardFlags, // 6003
    #[msg("가게 본인 결제 또는 제작자 본인 보상 결제는 허용되지 않습니다")]
    SelfPayment, // 6004
    #[msg("공동 서명자가 플랫폼 운영 키가 아닙니다")]
    InvalidPlatformSigner, // 6005
    #[msg("권한이 없습니다")]
    Unauthorized, // 6006
    #[msg("금고 잔액보다 큰 인출입니다")]
    InsufficientWithdrawBalance, // 6007
    #[msg("비율 설정이 올바르지 않습니다")]
    InvalidBps, // 6008
    #[msg("산술 오버플로")]
    MathOverflow, // 6009
}
