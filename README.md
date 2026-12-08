# 로컬 루프 (Local Loop)

> **In English.** Local Loop is performance-based ad settlement for local tourism on Solana. When a tourist pays at a shop by QR along a curated course, 10% of the payment is taken from the shop's prepaid ad budget (an on-chain vault) and split 40/20/40 between the course creator, the tourist (points) and the platform. The shop still receives the full payment. The deposit to the shop, the ad-fee deduction and the split run in one Solana transaction, so they succeed or fail together. Only the shop's wallet can withdraw its vault; the platform key is rejected (error 6006). Built for the Busan Blockchain Hackathon 2026 (Solana Venture track), running on devnet with a Gwangalli (Busan) demo course.

관광객이 코스를 따라 가게에서 QR로 결제하면, 가게가 미리 맡긴 광고비 예산에서 결제액의 10%가 **코스 제작자 40% · 관광객 포인트 20% · 플랫폼 40%** 로 나뉩니다. 가게는 결제액을 전액 받습니다. 가게 입금, 광고비 차감, 세 몫 배분이 **솔라나 거래 하나**에서 함께 성공하거나 함께 실패합니다.

- **부산 블록체인 해커톤 2026** (솔라나 재단 × DB증권) 출전작
- 트랙: **Solana Venture** · 지역: **부산** (데모 코스: 광안리 로컬 오션뷰 코스)
- 네트워크: **Solana devnet** (메인넷 운영과 실제 원화 충전은 범위 밖)

## 왜 필요한가

- 가게는 손님이 오든 안 오든 광고비를 먼저 냅니다. 숙박앱 입점 업체는 광고비로 월평균 199만 원을 쓰고, 그중 75%가 노출광고입니다 ([서플, 2026-09-15](https://supple.kr/news/cmu2382xn00a338t2lk0hjc04)).
- 좋은 코스를 만든 사람(여행자, 크리에이터, 현지 주민)은 그 코스가 만든 매장 매출에서 보상을 받을 방법이 없습니다.
- 가게, 제작자, 관광객은 서로 모르는 사이라서, 플랫폼 한 곳이 보고하는 정산 내역과 보관 자금을 그대로 믿기 어렵습니다.
- 부산을 찾는 외국인 관광객은 2026년 1~9월 393만 명(+47.0%), 카드 소비는 1조 162억 원(+51.9%)입니다 ([부산일보, 2026-11-06](https://www.busan.com/view/busan/view.php?code=2026110616381758611)). 그래서 부산 광안리에서 시작합니다.

로컬 루프는 광고비를 **실제 결제가 일어났을 때만** 빠지게 바꿉니다. 이 사실은 누구나 탐색기에서 확인할 수 있습니다.

## 어떻게 동작하나

1. 가게가 광고비 예산을 **금고**(프로그램 계정)에 맡깁니다. 남은 예산은 가게 지갑만 꺼낼 수 있고, 플랫폼 키로 꺼내려 하면 프로그램이 거절합니다.
2. 관광객이 코스를 고르고 가게의 주문 QR을 찍습니다. 지갑 화면에 가게, 금액, 예상 보상이 나옵니다. QR은 Solana Pay transaction request 방식입니다.
3. 승인하면 `pay` 명령 하나가 아래를 모두 처리합니다.
   - 가게 입금
   - 금고 차감
   - 제작자 · 관광객 · 플랫폼 배분
   - 가게 × 지갑별 방문 횟수 기록 (신규·재방문)
   - 주문 완료 처리
4. 같은 QR로 다시 결제하거나, 만료된 주문을 결제하거나, 금액을 바꾼 거래를 보내면 프로그램이 거절합니다.

예: 30,000원 결제 → 가게 30,000 전액 입금, 금고에서 광고비 3,000 차감 → 제작자 1,200 · 관광객 포인트 600 · 플랫폼 1,200

- **수익**: 플랫폼 몫은 광고비의 40%, 곧 코스를 거친 결제액의 4%입니다. 가게는 손님이 실제로 결제했을 때만 광고비를 냅니다.
- **확장 순서**: 부산 광안리 → 국내 관광지 → 외국인 관광객 결제

## 왜 솔라나인가

- **소액 분배**: 5,000원 결제의 광고비 500원을 200 · 100 · 200으로 나눠도, 수수료가 서명당 5,000 lamports로 고정이라 부담이 없습니다 ([Solana 문서: 수수료](https://solana.com/docs/core/fees)).
- **빠른 확정**: 계산대에서 손님을 세워 두지 않을 만큼 빨리 확정됩니다.
- **Solana Pay**: QR 한 번에 결제와 정산을 한 거래로 조립할 수 있습니다.

## devnet 배포

| 항목 | 주소 |
|---|---|
| 프로그램 `ad_vault` | [`AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA`](https://explorer.solana.com/address/AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA?cluster=devnet) |
| 결제 토큰 (Token-2022, 소수점 0자리, 시험용) | [`6bLEWhifWMSi8ahAJiwrD1vwmCUVsGbJM8o5HqRFWjZp`](https://explorer.solana.com/address/6bLEWhifWMSi8ahAJiwrD1vwmCUVsGbJM8o5HqRFWjZp?cluster=devnet) |
| 설정 계정 `Config` | [`CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB`](https://explorer.solana.com/address/CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB?cluster=devnet) |

**대표 거래**: [30,000원 결제 한 건 → 가게 30,000 입금 + 제작자 1,200 · 관광객 600 · 플랫폼 1,200 배분](https://explorer.solana.com/tx/2MHaCfvetbF7mrPB7k8HmJzUo3CPQnUEhxMycGDccF5fBaKrYYpR6vTR8FNzHK5ypbztDEFW6LxSD9PWGVN79Py3?cluster=devnet) (devnet, 거래 하나)

가게, 관광객, 제작자 지갑 주소는 [`src/shared/deployments/devnet.json`](src/shared/deployments/devnet.json)에 있습니다. 시연 출연진은 리셋할 때마다 바뀝니다.

## 화면

| 경로 | 내용 |
|---|---|
| `/` | 소개 홈페이지 |
| `/tourist` | 관광객: 코스 고르기, 지갑 잔액, 포인트 |
| `/tourist/pay/[orderId]` | 관광객 웹 결제 (QR 대신 쓰는 경로) |
| `/merchant` | 가게: 금고 예치·인출, 주문 QR, 결제·광고비 성과 리포트 |
| `/creator` | 코스 제작자: 코스별 결제 건수와 예정 수익 |

결제가 막히면(잔액 부족, 주문 만료, 연결 실패 등) 가게 화면과 결제 화면에 이유와 해결 방법을 팝업으로 보여 줍니다. Phantom은 서버가 거절한 이유를 표시하지 않기 때문입니다.

## 코드 읽는 순서 (심사용)

핵심 주장 하나("결제 한 건 = 가게 입금 + 광고비 배분, 함께 성공하거나 함께 실패")를 따라가는 순서입니다.

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | [`src/anchor/programs/ad_vault/src/instructions/pay.rs`](src/anchor/programs/ad_vault/src/instructions/pay.rs) | `pay` 명령 하나가 가게 입금 → 금고 차감 → 40/20/40 배분 → 방문 횟수 → 주문 완료를 한 거래에서 처리 |
| 2 | [`src/anchor/programs/ad_vault/src/math.rs`](src/anchor/programs/ad_vault/src/math.rs) | 광고비 10%와 세 몫 계산 (내림, 남는 1원 단위는 플랫폼 몫) |
| 3 | [`src/anchor/programs/ad_vault/src/instructions/withdraw.rs`](src/anchor/programs/ad_vault/src/instructions/withdraw.rs) | 금고는 가게 지갑만 인출. 플랫폼 키는 `Unauthorized(6006)`로 거절 |
| 4 | [`src/anchor/programs/ad_vault/src/error.rs`](src/anchor/programs/ad_vault/src/error.rs) | 오류 코드 10개 `6000~6009` (주문 만료, 금고 부족, 자기 가게 결제, 권한 없음 등) |
| 5 | [`src/shared/tx.ts`](src/shared/tx.ts) · [`src/web/src/lib/server/pay.ts`](src/web/src/lib/server/pay.ts) | QR을 찍으면 서버가 주문을 검사하고 결제 거래를 조립해 플랫폼이 공동 서명 (Solana Pay transaction request) |
| 6 | [`src/tests/scenario/scenario.test.ts`](src/tests/scenario/scenario.test.ts) | 시연 1~6과 거절 경우를 로컬 체인(Surfpool)에서 재현하는 시나리오 테스트 |

설계 근거는 [온체인 설계](proc/spec/architecture/onchain_program.md)와 [결정 기록](proc/spec/decisions/)에 있습니다. 코드 주석과 문서는 한국어입니다.

## 폴더

```
src/
├── anchor/     # 온체인 프로그램 (Anchor 1.1.2, Rust)
├── shared/     # 프로그램과 웹이 같이 쓰는 코드: IDL, PDA, 정산 계산, 거래 조립, 배포 주소
├── scripts/    # 토큰 발행, 온체인 시드, 시연 리셋, 로컬넷
├── tests/      # 프로그램 테스트 (단위 + Surfpool 시나리오)
└── web/        # Next.js 16 데모 웹 (API, SQLite, 화면)
proc/
├── spec/       # 명세: PRD, 결정 기록(ADR), 온체인·API 설계, 화면
├── plan/       # 작업 계획과 단계별 지시서
├── research/   # 시장·기술 조사
└── state/      # 진행 현황과 단계별 인수인계·검수 기록
```

## 실행

필요한 것: Node 24, Bun, Solana CLI, (프로그램을 빌드하려면) Anchor 1.1.2 · Surfpool

```bash
cp .env.example .env          # devnet이면 DEVNET_RPC_URL에 자신의 RPC 주소
cd src && bun install && cd web && bun install && cd ../..

# 테스트
cd src/web && bun run typecheck && bun run test

# 데모 웹 (http://127.0.0.1:9100)
SOLANA_CLUSTER=devnet bash src/web/scripts/run.sh dev
```

- 지갑 키(`.keys/`)와 `.env`는 저장소에 없습니다. 로컬넷에서 처음부터 다시 만드는 순서(키 → 토큰 발행 → 온체인 시드 → 웹)는 [온체인 설계 §8 · §11](proc/spec/architecture/onchain_program.md)에 있습니다.
- 휴대폰 지갑으로 QR을 찍으려면 https 주소가 필요합니다. `bash src/web/scripts/tunnel.sh`로 터널을 열고, 그 주소를 `PUBLIC_BASE_URL`에 넣어 웹을 켭니다.

## 문서

- 해커톤 PRD: [proc/spec/prd_hackathon.md](proc/spec/prd_hackathon.md)
- 제품 정의 · 사업 모델: [product.md](proc/spec/product.md) · [business_model.md](proc/spec/business_model.md)
- 온체인 설계: [onchain_program.md](proc/spec/architecture/onchain_program.md) · API: [proc/spec/api/](proc/spec/api/README.md)
- 결정 기록: [proc/spec/decisions/](proc/spec/decisions/)
- 개발 방식: 여러 AI 에이전트가 초안 → 설계 → 개발 → 교차 검수 순서로 나눠 작업했습니다 ([agent_workflow.md](proc/spec/work-rules/agent_workflow.md), 검수 기록은 [proc/state/handoffs/](proc/state/handoffs/)). 작업 틀은 [SPARK 하네스](docs/SPARK_harness.md)입니다.

## 알려진 한계

- **업그레이드 권한**: 지금 프로그램 업그레이드 권한은 팀(플랫폼 키)에 있습니다. 현재 코드에는 플랫폼이 금고를 꺼낼 명령이 없고, 시도하면 거절됩니다(6006). 하지만 코드를 바꾸면 달라질 수 있습니다. 실서비스에서는 멀티시그, 변경 예고 기간, 보안 감사 뒤 동결을 검토합니다.
- **수수료**: 관광객 지갑이 거래 수수료와 새 계정 자리값을 devnet SOL로 냅니다. 수수료 대납은 후속 범위입니다.
- **규제**: 원화 기반 토큰, 선불 보증금, 포인트·정산 구조는 규제·법률 검토가 필요합니다.
- **토큰**: 이 저장소의 결제 토큰은 devnet 시험용이며 실제 가치가 없습니다.
