# 명세 인덱스 — 관광 코스 QR 결제·정산 플랫폼 「로컬 루프」

- 작성일: 2026-12-01 (최종 동기화: 2026-12-07, [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md). 서비스명: 2026-12-08 [ADR-017](decisions/ADR-017_서비스명_로컬루프.md))
- 근거 자료: `input/`
  - `# 부산 방문 정산 플랫폼 (솔라나 해커톤 아이디어).txt` (이하 **txt**)
  - `솔라나_관광코스_QR결제_대화정리.md` (이하 **md**)
  - `1796112094928.png` 개념도 「참여형 경제」(처음 이름, 2026-12-08 「로컬 루프」로 바뀜) (이하 **이미지**)
  - `Solana Venture 트랙 아이디어 방향 안내.docx` (수상작 12선 및 RFS 분석: [리서치](../research/20261207_SolanaVenture_수상작_프로세스분석.md))

## 상태 표기

| 표기 | 뜻 | 개발 시 취급 |
|---|---|---|
| `[확정]` | 유저가 결정한 사항 | 그대로 구현 |
| `[잠정]` | 입력 자료·데모 기본값으로 쓰지만 바뀔 수 있음 | 설정값·교체 가능한 구조로 구현 |
| `[미정]` | 아직 결정하지 않음 | 임의로 정하지 않는다. 필요하면 유저에게 확인 |
| `[보류]` | 유저가 결정을 명시적으로 미룸 | 어느 쪽으로 정해져도 바꿀 수 있게 설계 |

## 결정 현황 (2026-12-07, ADR-012 반영)

> **해커톤 데모의 최상위 기준은 [PRD](prd_hackathon.md)와 [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md)다.** 다른 spec 문서와 어긋나면 PRD 및 ADR-012를 따른다.

| 항목 | 상태 | 내용 | 문서 |
|---|---|---|---|
| 서비스명 | `[확정]` | **「로컬 루프」** (2026-12-08, 「참여형 경제」에서 바꿈) | [ADR-017](decisions/ADR-017_서비스명_로컬루프.md) |
| 데모 범위 | `[확정]` | 광안리 로컬 오션뷰 코스 1개, 가상 가게 2곳(`광안리 파도 카페`, `광안리 등대 소품샵`). 금고 예치·인출, QR 주문 결제(기본 만료 300초 + 3초 만료 테스트), 코스 경유 광고비 자동 분배, 온체인 신규/재방문 횟수 기록, 중복 결제 방지, 추천 노출 중단·재개. 후속: 포인트 사용, 제작자 실제 지급, 수수료 대납, 지도 편집, NFT, 환불 | [PRD](prd_hackathon.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md), [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) |
| 가게 비용 | `[확정]` | 보증금(광고비 예산)을 맡기고, 코스를 따라 결제가 일어날 때만 결제 금액의 10%를 **보증금에서** 광고비로 차감. 가게는 결제액 전액 수령 | [ADR-002](decisions/ADR-002_가게비용_보증금과매출비율.md), [ADR-005](decisions/ADR-005_보증금_성과형광고비예산.md) |
| 보증금 보관 | `[확정]` | 가맹점별 온체인 금고(PDA), 누구나 잔액 확인, 남은 잔액은 가맹점 본인 서명으로만 회수 (플랫폼 키 인출 거절) | [ADR-005](decisions/ADR-005_보증금_성과형광고비예산.md), [PRD §3](prd_hackathon.md) |
| 광고비 차감·배분 실행 | `[확정]` | 솔라나 온체인 프로그램이 결제와 한 거래(`pay` 단일 명령)로 실행. 서버는 결과를 장부에 옮겨 적기만 함 | [ADR-007](decisions/ADR-007_광고비차감배분_온체인실행.md), [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) |
| 재방문 코스 결제 & 방문 기록 | `[확정]` | **재방문 코스 결제에도 처음과 동일하게 광고비(10%) 차감 및 40/20/40 배분**. 코스 밖 결제와 예산 부족 무보상 재승인 결제만 광고비 0원. 온체인 `VisitRecord` PDA는 신규 유입(1회차) vs 재방문(2회차+) 횟수 검증 지표로 사용 | [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) |
| 건당 광고비 상한 | `[확정]` | **두지 않음** (`광고비 = floor(결제액 × 10%)`). 제작자 40% · 포인트 20% · 플랫폼 40%(내림 잔여분 플랫폼). 총 차감 한도는 맡긴 보증금까지 | [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) ([ADR-010](decisions/ADR-010_건당광고비상한_삭제.md) 복원) |
| 예산 부족 & 노출 기준 | `[확정]` | 금고 잔액이 추천 최소 기준(`3,000`, 설정값) 미만이면 추천 숨김. 결제 중 실제 필요 광고비보다 부족하면 보상 거래(`expect_reward=true`) 전체 실패 → '보상 없음' 안내 후 무보상(`expect_reward=false`) 재승인 | [settlement §4.6](rules/settlement_rules.md), [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) |
| 기술 스택 & 수수료/Rent | `[확정]` | Next.js 웹앱 + Anchor 1.x 금고 프로그램(`src/`), Token-2022(소수점 0), Solana Pay(및 웹 URL QR 폴백), SQLite(`data/`), Surfpool, devnet. 데모에서는 관광객 지갑(Phantom)이 수수료·신규 PDA Rent를 devnet SOL로 부담하고 플랫폼 키는 주문·코스 확인 Co-signer로만 서명 | [ADR-008](decisions/ADR-008_기술스택_웹앱_Anchor.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md), [ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) |
| 결제 수단 | `[확정]` | 원화와 1:1인 자체 토큰 (원화 기반 코인). 외국인 해외 지갑 결제는 확장 3단계 검토 | [ADR-001](decisions/ADR-001_결제수단_원화1대1토큰.md) |
| 관광객 보상 | `[확정]` | 실서비스: 기념 NFT + 사용 가능 포인트. 데모: 온체인 포인트 적립·표시만 (NFT, 포인트 사용은 후속) | [ADR-003](decisions/ADR-003_관광객보상_NFT와포인트.md), [ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md) |
| 정산 기준 | `[보류]` | 제작자 몫 확정·지급 시점 (데모는 "예정 수익" 기록·표시로 확정) | [정산 규칙 §5](rules/settlement_rules.md) |
| 출전 트랙 & 대상 지역 | `[확정]` | 부산 블록체인 해커톤 2026 **Solana Venture** 트랙 / **부산 광안리** (가상 가게 2곳) | [ADR-006](decisions/ADR-006_출전트랙_SolanaVenture_부산.md), [seed_data §2](FSD/seed_data.md) |
| 온체인 설계 | `[확정]` (데모) | `ad_vault` 명령 5개(`init_config`·`register_creator`·`deposit`·`pay`·`withdraw`), PDA 토큰 계정, 주문 약속 = 플랫폼 공동 서명, 자작 결제 거절, 데모 리셋은 새 출연진 방식, `order_id` = 밀리초×1000 | [ADR-013](decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md), [onchain_program](architecture/onchain_program.md) |
| 결제 요청 API | `[확정]` (데모) | 코스 선택을 지갑에 연결, 두 QR이 한 엔드포인트(`/api/pay/{id}`), 보상 없는 재승인 `?reward=0`, 서버 사전 검사 + 시연 스위치 `DEMO_SKIP_PRECHECK` | [ADR-014](decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md), [api/](api/README.md) |

미정 항목 전체 목록: [decisions/open_questions.md](decisions/open_questions.md)

## 문서 목록

| 문서 | 내용 |
|---|---|
| [hackathon_guideline.md](hackathon_guideline.md) | **최상위 기준: 부산 블록체인 해커톤 2026** — 일정, 트랙, 심사 관점, 판단 원칙, 하지 않는 것 (가장 먼저 읽을 것) |
| [prd_hackathon.md](prd_hackathon.md) | **해커톤 PRD** — 데모 범위, 결제·광고비 규칙, 시연 순서와 완료 기준, 개발 역할, 심사 Q&A ([ADR-011](decisions/ADR-011_PRD기준_데모범위_재정의.md)·[ADR-012](decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) 반영) |
| [pitch_qna.md](pitch_qna.md) | 발표 예상 질문 12개: 30초 답변, 근거, 꼬리 질문, 남은 결정 |
| [business_model.md](business_model.md) | **사업 구조: 성과형 광고** (먼저 읽을 것) |
| [product.md](product.md) | 문제 정의, 목표, 페르소나, 블록체인을 쓰는 이유 |
| [FSD/features.md](FSD/features.md) | MoSCoW, 구조도, 정보 구조, 화면 명세 초안 |
| [FSD/seed_data.md](FSD/seed_data.md) | 시연용 초기 데이터와 기대 숫자 |
| [user-flow/scenarios.md](user-flow/scenarios.md) | 역할별 시나리오, 결제 흐름도 |
| [rules/settlement_rules.md](rules/settlement_rules.md) | 토큰·QR·보증금·차감·포인트·NFT·환불·부정 방지 규칙 |
| [rules/permission_rules.md](rules/permission_rules.md) | 역할별 권한(RBAC), 인증 |
| [architecture/data_model.md](architecture/data_model.md) | 데이터 모델(ERD 초안), 온체인/오프체인 경계 |
| [architecture/onchain_program.md](architecture/onchain_program.md) | **온체인 프로그램 설계** — 환경 기준·소스 배치, 계정(PDA 시드·필드·`8 + INIT_SPACE`·Rent), 명령 5개(인자·컴파일 확인한 `#[account(...)]` 제약·검사 순서·토큰 이동), 오류 코드, 광고비 계산, 시드·리셋 스크립트 입출력, `.env`·`src/shared/` 규격, 시연 대응, 빌드·테스트·배포 절차 |
| [architecture/diagrams.md](architecture/diagrams.md) | **ADR-012 기준 최신 도면** — 시스템 구성과 온·오프체인 경계, 돈 흐름, 계정 관계, 결제 순서도(Solana Pay·웹 QR 폴백·예산 부족 재승인), `pay` 검사 순서, 주문·추천 노출 상태 전이, 인출 권한 (mermaid) |
| [architecture/claude_design/](architecture/claude_design/README.md) | Claude Design 보드 원본 (ADR-012 이전 숫자, 참고용) |
| [architecture/tech_stack.md](architecture/tech_stack.md) | 확정 기술 스택 및 개발·배포 환경 |
| [api/](api/README.md) | **API 설계** — 주문 생성·조회와 스플릿 영수증(`SplitReceiptCard`) 구조, Solana Pay transaction request(GET/POST)와 서버의 코스 정보 서명(공동 서명), 웹 결제 QR 폴백 계약, 조회·데모 API, SQLite DDL |
| [design/brand.md](design/brand.md) | **브랜드 기준** — 로고 뜻(세 띠 = 광고비 40 : 20 : 40), 로고 파일과 쓰는 법, 색표와 WCAG 대비, 글꼴(Pretendard OFL)·숫자 표기, 모양·움직임 원칙, 디자인 토큰, 결제 테스트 토큰 이름·기호 제안 |
| [design/screens.md](design/screens.md) | **화면 디자인** — 소개 홈페이지 구간 ①~⑦과 시연 화면(관광객·결제·영수증·가게·제작자)의 레이아웃, 바뀐 점, 스크린샷 경로 |
| [nfr/security_compliance.md](nfr/security_compliance.md) | 보안, 개인정보, 국내 규제 위험 |
| [work-rules/ai_rules.md](work-rules/ai_rules.md) | 이 명세로 개발할 AI의 행동 규칙 |
| [work-rules/roadmap.md](work-rules/roadmap.md) | 단계별 로드맵과 검증 체크리스트 |
| [work-rules/agent_workflow.md](work-rules/agent_workflow.md) | 멀티 에이전트 협업 단계와 산출물 |
| [decisions/](decisions/) | ADR-001~018, 미정 항목 목록 |
