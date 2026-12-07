# 명세 인덱스 — 관광 코스 QR 결제·정산 플랫폼 (초안)

- 작성일: 2026-12-01
- 단계: **완전 초안**. 아직 정하지 않은 항목이 많다. 상태 표기를 반드시 확인하고 읽는다.
- 근거 자료: `input/`
  - `# 부산 방문 정산 플랫폼 (솔라나 해커톤 아이디어).txt` (이하 **txt**)
  - `솔라나_관광코스_QR결제_대화정리.md` (이하 **md**)
  - `1796112094928.png` 개념도 「참여형 경제」 (이하 **이미지**)

## 상태 표기

| 표기 | 뜻 | 개발 시 취급 |
|---|---|---|
| `[확정]` | 유저가 결정한 사항 | 그대로 구현 |
| `[잠정]` | 입력 자료·데모 기본값으로 쓰지만 바뀔 수 있음 | 설정값·교체 가능한 구조로 구현 |
| `[미정]` | 아직 결정하지 않음 | 임의로 정하지 않는다. 필요하면 유저에게 확인 |
| `[보류]` | 유저가 결정을 명시적으로 미룸 | 어느 쪽으로 정해져도 바꿀 수 있게 설계 |

## 결정 현황 (2026-12-07)

> **해커톤 데모의 최상위 기준은 [PRD](prd_hackathon.md)다** ([ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md), 2026-12-07). 다른 spec 문서와 어긋나면 PRD를 따른다.

| 항목 | 상태 | 내용 | 문서 |
|---|---|---|---|
| 데모 범위 | `[확정]` | 광안리 코스 1개, 가상 가게 2곳. 금고 예치·인출, QR 주문 결제, 첫 결제 판정, 광고비 자동 분배, 중복 결제 방지, 추천 노출 중단·재개. 후속: 포인트 사용, 제작자 실제 지급, 수수료 대납, 지도 편집, NFT, 환불 | [PRD](prd_hackathon.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md) |
| 가게 비용 | `[확정]` | 보증금(광고비 예산)을 맡기고, 결제가 일어날 때만 결제 금액의 %를 **보증금에서** 광고비로 차감. 가게는 결제액 전액 수령 | [ADR-002](decisions/ADR-002_가게비용_보증금과매출비율.md), [ADR-005](decisions/ADR-005_보증금_성과형광고비예산.md) |
| 보증금 보관 | `[잠정]` | 가맹점별 온체인 금고, 누구나 잔액 확인, 남은 잔액은 가맹점 본인만 돌려받음 | [ADR-005](decisions/ADR-005_보증금_성과형광고비예산.md) |
| 광고비 차감·배분 실행 | `[확정]` | 솔라나 온체인 프로그램이 결제와 한 거래로 실행. 서버는 결과를 장부에 옮겨 적기만 함 | [ADR-007](decisions/ADR-007_광고비차감배분_온체인실행.md) |
| 기술 스택 | `[확정]` | Next.js 웹앱 + Anchor 1.x 금고 프로그램, Token-2022 결제 토큰, Solana Pay, SQLite, devnet. 코드는 구글 드라이브 밖 GitHub 저장소 | [ADR-008](decisions/ADR-008_기술스택_웹앱_Anchor.md) |
| 첫 결제 판정·포인트·수수료·지갑 | `[확정]` | 첫 결제 판정(가게 × 지갑 방문 기록)과 포인트 적립은 온체인. 포인트 사용은 후속. 수수료 대납은 후속이라 데모는 관광객 지갑이 devnet SOL로 수수료를 냄. 관광객 지갑은 Phantom (예비: 일반 주문 QR → 고객 웹 화면) | [ADR-009](decisions/ADR-009_첫결제판정_포인트_수수료_지갑.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md) |
| 건당 광고비 상한 | `[확정]` | **3,000**. 광고비 = min(결제액 × 10%, 3,000), 제작자 40 · 포인트 20 · 플랫폼 40 (잔여분 플랫폼). 12/3의 "상한 없음"은 뒤집음 | [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md) (ADR-010 대체) |
| 예산 부족 처리 | `[확정]` | 잔액 3,000 미만이면 추천 숨김. 결제 중 부족하면 보상 거래 전체 실패 → 보상 없는 재승인 | [settlement §4.6](rules/settlement_rules.md) |
| 결제 방식 | `[확정]` | QR 결제 | [정산 규칙 §3](rules/settlement_rules.md) |
| 결제 수단 | `[확정]` | 원화와 1:1인 자체 토큰 (원화 기반 코인). 2026-12-02 "일단 원화 기반"으로 재확인. 외국인 해외 지갑 결제는 확장 단계에서 검토 | [ADR-001](decisions/ADR-001_결제수단_원화1대1토큰.md) |
| 관광객 보상 | `[확정]` | 실서비스: 기념품 성격의 NFT + 소량의 사용 가능 포인트. 데모: 포인트 적립·표시만 (NFT, 포인트 사용은 후속) | [ADR-003](decisions/ADR-003_관광객보상_NFT와포인트.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md) |
| 정산 기준 | `[보류]` | 누구에게 언제 분배를 확정할지 | [정산 규칙 §5](rules/settlement_rules.md) |
| 출전 트랙 | `[확정]` | 부산 블록체인 해커톤 2026의 Solana Venture 트랙 | [ADR-006](decisions/ADR-006_출전트랙_SolanaVenture_부산.md), [가이드라인](hackathon_guideline.md) |
| 대상 지역 | `[확정]` | 부산. 데모 코스는 **광안리** (2026-12-02). 가게는 **가상 가게 2곳** (2026-12-07 PRD) | [ADR-006](decisions/ADR-006_출전트랙_SolanaVenture_부산.md), [seed_data §2](FSD/seed_data.md) |

미정 항목 전체 목록: [decisions/open_questions.md](decisions/open_questions.md)

## 문서 목록

| 문서 | 내용 |
|---|---|
| [hackathon_guideline.md](hackathon_guideline.md) | **최상위 기준: 부산 블록체인 해커톤 2026** — 일정, 트랙, 심사 관점, 판단 원칙, 하지 않는 것 (가장 먼저 읽을 것) |
| [prd_hackathon.md](prd_hackathon.md) | **해커톤 PRD** — 데모 범위, 결제·광고비 규칙, 시연 순서와 완료 기준, 개발 역할, 심사 Q&A (2026-12-07, 데모 구현의 기준) |
| [pitch_qna.md](pitch_qna.md) | 발표 예상 질문 11개: 30초 답변, 근거, 꼬리 질문, 남은 결정 |
| [business_model.md](business_model.md) | **사업 구조: 성과형 광고** (먼저 읽을 것) |
| [product.md](product.md) | 문제 정의, 목표, 페르소나, 블록체인을 쓰는 이유 |
| [FSD/features.md](FSD/features.md) | MoSCoW, 구조도, 정보 구조, 화면 명세 초안 |
| [FSD/seed_data.md](FSD/seed_data.md) | 시연용 초기 데이터와 기대 숫자 |
| [user-flow/scenarios.md](user-flow/scenarios.md) | 역할별 시나리오, 결제 흐름도 |
| [rules/settlement_rules.md](rules/settlement_rules.md) | 토큰·QR·보증금·차감·포인트·NFT·환불·부정 방지 규칙 |
| [rules/permission_rules.md](rules/permission_rules.md) | 역할별 권한(RBAC), 인증 |
| [architecture/data_model.md](architecture/data_model.md) | 데이터 모델(ERD 초안), 온체인/오프체인 경계 |
| [architecture/tech_stack.md](architecture/tech_stack.md) | 기술 스택 후보 (미확정) |
| [nfr/security_compliance.md](nfr/security_compliance.md) | 보안, 개인정보, 국내 규제 위험 |
| [work-rules/ai_rules.md](work-rules/ai_rules.md) | 이 명세로 개발할 AI의 행동 규칙 |
| [work-rules/roadmap.md](work-rules/roadmap.md) | 단계별 로드맵과 검증 체크리스트 |
| [decisions/](decisions/) | ADR, 미정 항목 목록 |

## 아직 작성하지 않은 항목

- **브랜딩** (서비스명, 슬로건, 톤앤매너, 문구): 서비스명 `[미정]`. 이미지의 제목 "관광 실물 경제 토큰 결제 시스템 「참여형 경제」"를 작업명으로 쓴다.
- **디자인 시스템** (색, 글꼴, 레이아웃): 기술 스택은 정해졌다 ([ADR-008](decisions/ADR-008_기술스택_웹앱_Anchor.md)). 화면 구성이 정해진 뒤 작성한다.
