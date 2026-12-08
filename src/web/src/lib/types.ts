// API 응답 타입 (서버·화면 공용, 브라우저에서도 가져온다 — 서버 모듈을 가져오지 않는다).

export interface OrderView {
  order_id: string;
  merchant_id: string;
  merchant_name: string;
  merchant_wallet: string;
  receive_token_account: string;
  payment_mint: string;
  amount: number;
  ttl_seconds: number;
  created_at: number;
  expires_at: number;
  status: "pending" | "paid" | "expired";
  solana_pay_url: string;
  web_pay_url: string;
  phantom_browse_url: string;
}

export interface RewardPreview {
  course_id: string | null;
  course_title: string | null;
  on_course: boolean;
  status: "reward" | "budget_short" | "off_course";
  ad_fee: number;
  creator_share: number;
  point_share: number;
  platform_share: number;
  vault_balance: number;
  reward_available: boolean;
}

export interface ReceiptSplit {
  role: "creator" | "points" | "platform";
  label: string;
  amount: number;
  bps: number;
  account: string;
  includes_remainder?: boolean;
}

export interface Receipt {
  order_id: string;
  merchant: { id: string; name: string; wallet: string };
  tourist: string;
  paid_at: number;
  amount: number;
  merchant_received: number;
  ad_fee: number;
  ad_fee_bps: number;
  splits: ReceiptSplit[];
  creator_share: number;
  point_share: number;
  platform_share: number;
  reward_status: "rewarded" | "no_reward_budget" | "off_course";
  on_course: boolean;
  rewarded: boolean;
  course: { id: string; title: string } | null;
  creator: string;
  visit_seq: number;
  visit_label: "신규" | "재방문";
  vault_balance_after: number | null;
  tx_signature: string | null;
  explorer_url: string | null;
  order_record: string;
}

/** 주문의 마지막 결제 시도 (orders §3.3, ADR-016). 가게 화면이 Phantom 대신 거절 이유를 보여 주는 재료. */
export interface LastAttempt {
  /** 이 주문의 시도 번호 (1부터, POST /api/pay가 끝날 때마다 +1). 같은 시도를 두 번 띄우지 않는 기준 */
  seq: number;
  /** rejected: 서버가 거절 · issued: 거래를 발급해 지갑에 보냄 */
  kind: "rejected" | "issued";
  /** rejected: 오류 코드 · issued: null */
  code: string | null;
  message: string;
  /** rejected: 숫자·참거짓·field만 · issued: {on_course, expect_reward} */
  details: Record<string, unknown>;
  /** 서버 기록 시각 (unix 초) */
  at: number;
  /** 줄인 지갑 주소 "앞4…뒤4" */
  account: string | null;
}

export interface OrderResponse {
  order: OrderView;
  reward_preview: RewardPreview | null;
  receipt: Receipt | null;
  last_attempt: LastAttempt | null;
}

export interface PublicConfig {
  cluster: "devnet" | "localnet";
  rpc_url: string;
  program_id: string;
  payment_mint: string;
  token_program: string;
  min_recommend_balance: number;
  order_ttl: { default: number; test: number };
  demo_mode: boolean;
  demo_skip_precheck: boolean;
  /** 데모 서명 보조·플랫폼 인출 시도·변조 시연 버튼을 보일지. demo_mode이고 이 요청이 촬영 PC(localhost)에서 왔을 때만 true (ADR-015). */
  demo_sign: boolean;
  explorer: { tx: string; address: string };
  public_base_url: string;
}

export interface CourseStop {
  seq: number;
  merchant_id: string;
  name: string;
  category: string;
  vault_balance: number;
  recommended: boolean;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  creator: { id: string; wallet: string; display_name: string };
  stops: CourseStop[];
}

export interface MerchantListItem {
  id: string;
  name: string;
  category: string;
  wallet: string;
  vault_balance: number;
  recommended: boolean;
}

export interface Dashboard {
  merchant: { id: string; name: string; wallet: string; category: string };
  vault: {
    vault_pda: string;
    vault_token_account: string;
    balance: number;
    recommended: boolean;
    min_recommend_balance: number;
    explorer_url: string;
  } | null;
  stats: {
    total_deposited: number;
    total_withdrawn: number;
    total_ad_fee: number;
    reward_sales: number;
    payments: number;
    reward_payments: number;
    new_visitors: number;
    repeat_payments: number;
  } | null;
  summary: string | null;
  wallet_token_balance: number;
  recent_orders: (OrderView & { receipt: Receipt | null })[];
}

export interface ApiErrorBody {
  error?: { code: string; message: string; details?: Record<string, unknown> };
  message?: string;
  code?: string;
  details?: Record<string, unknown>;
}

export interface DemoWallet {
  key: string;
  role: "tourist" | "merchant";
  id: string;
  label: string;
  wallet: string;
}
