# 멀티 에이전트 작업 흐름 (Orca)

2026-12-07 유저 결정: 구현부터는 Orca에서 **Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수)** 순서로 진행한다.

- 에이전트끼리 대화 기억을 공유하지 않는다. **앞 단계의 결과는 파일과 git 브랜치로만 넘긴다.** 다음 에이전트는 그 파일을 먼저 읽는다.
- Orca는 "A가 끝나면 B를 시작"하는 자동 연결이 없다 ([Orca 문서](https://orca.dev/docs/model/worktrees)). 단계를 넘기는 것은 오너(또는 통합 담당)가 한다.
- 공통 규칙(작업대, 현황판, 인수인계, 병합)은 [AGENTS.md](../../../AGENTS.md)의 "멀티 에이전트 협업" 절을 따른다.
- 모든 단계의 기준: [해커톤 가이드라인](../hackathon_guideline.md), [PRD](../prd_hackathon.md) ([ADR-011](../decisions/ADR-011_PRD기준_데모범위_재정의.md)). 마감은 예선 제출 **2026-12-09**.

## 1. 단계 요약

| 단계 | 에이전트 | 브랜치 (작업대) | 먼저 읽을 것 | 남길 것 | 끝난 기준 |
|---|---|---|---|---|---|
| 0. 개발 환경 | 오너 또는 메인 작업대의 Claude | `main` | [tech_stack](../architecture/tech_stack.md) | 설치 결과를 `proc/state/CURRENT_STATE.md`에 기록 | WSL에서 `anchor --version`, `solana --version`, `surfpool --version`이 나온다. devnet SOL 확보 |
| 1. 초안 | Antigravity | `antigravity/draft` | 가이드라인, PRD, `proc/spec/` 전체 | `proc/plan/YYYY-MM-DD_구현초안.md` + 인수인계 파일 | 아래 §2.1 항목이 모두 있다 |
| 2. 설계 | Claude | `claude/design` (1단계 병합 뒤 `main`에서) | 1단계 초안, `proc/spec/` | 설계 문서(§2.2), 필요하면 ADR + 인수인계 파일 | 개발자가 이 문서만 보고 계정·명령·API를 만들 수 있다 |
| 3. 개발 | Claude | `claude/program` → `claude/web` (2단계 병합 뒤 `main`에서) | 2단계 설계, [seed_data](../FSD/seed_data.md), [scenarios §3](../user-flow/scenarios.md) | `src/` 코드, 테스트, 단계마다 인수인계 파일 | [seed_data §4](../FSD/seed_data.md)의 시연 숫자가 테스트와 devnet에서 그대로 나온다 |
| 4. 검수 | Codex | `codex/review-<대상>` (자기 작업대) | 작성자의 인수인계 파일, `git diff main...<작성자 브랜치>` | 검수 결과 인수인계 파일 (`/cross-review`) | 🟢 PASS. REJECT면 작성자가 자기 브랜치에서 고치고 다시 검수 |

## 2. 단계별 산출물

### 2.1 Antigravity — 구현 초안 (`proc/plan/YYYY-MM-DD_구현초안.md`)
- 폴더 구조 제안 (`src/` 아래 프로그램·웹·공용 코드의 위치)
- 모듈 나누기와 의존 순서
- 작업 순서: 시연 1·2·4·5가 먼저 돌게 하고, 그다음 시연 3, 마지막에 시연 6과 별도 검증 ([가이드라인](../hackathon_guideline.md) §5 원칙 2 "끝까지 도는 흐름 하나")
- 막힐 곳과 위험 (Phantom이 devnet Solana Pay QR을 여는지, Token-2022 계정 처리, 거래 크기 등)
- 명세끼리 어긋나거나 빠진 곳 → **명세를 고치지 말고** "질문" 목록으로 남긴다
- 시간 상한: 1~2시간

### 2.2 Claude — 설계 도면
| 문서 | 내용 |
|---|---|
| `proc/spec/architecture/onchain_program.md` | 계정(PDA 시드, 필드, 크기), 명령(인자, 서명자, 검사 순서, 토큰 이동), 오류 코드, 광고비 계산(min·floor·잔여분) |
| `proc/spec/api/` | 주문 생성·조회 API, Solana Pay transaction request(GET/POST) 계약, 서버의 코스 정보 서명 형식 |
| `proc/spec/architecture/diagrams.md` | 구성도, 결제 거래 순서도, 주문 상태 전이 (mermaid) |
| `proc/spec/decisions/ADR-0NN_*.md` | 설계 중 내린 결정. 예: 보상 없는 결제를 별도 명령으로 둘지 (Q-25) |
- 화면 목록은 [features.md](../FSD/features.md) §1 Must와 §4를 그대로 쓴다. 바꿀 때만 고친다.
- 시간 상한: 2~3시간

### 2.3 Claude — 개발 순서
1. `claude/program`: Anchor 프로그램 + 테스트 (Surfpool). `deposit` → `pay`(한 거래) → `withdraw`(가게 서명만) → 주문 재결제 거절 → 예산 부족·보상 없는 결제
2. devnet 배포, 결제 토큰 발행, 시드 데이터 등록
3. `claude/web`: 가게 주문 화면·QR → 관광객 결제 화면 → 시연용 정산 내역 → 코스 목록·추천
- 1이 끝나면 인수인계 파일을 쓰고 **바로 Codex 검수를 요청**한다. Claude는 그동안 3을 진행한다 (검수를 마지막 한 번으로 미루지 않는다).

### 2.4 Codex — 검수 기준 (`/cross-review`)
- 명세 일치: PRD, [settlement_rules](../rules/settlement_rules.md), [seed_data §4](../FSD/seed_data.md)의 숫자 (12,345 → 1,234 → 493 / 246 / 495 포함)
- 온체인 보안: 서명자 검사, PDA 시드·bump, 계정 소유자·mint 검사, 금액 오버플로, 플랫폼 키 인출 거절, 같은 주문 재결제 거절, 만료 검사
- 한 거래 원자성: 어느 단계든 실패하면 잔액·기록이 바뀌지 않는다
- 테스트가 실제로 돌고 통과하는지 (Surfpool/`anchor test`)

## 3. 일정 (권장, D-2 기준)

| 때 | 할 일 |
|---|---|
| 12/7 | 0단계 환경, 1단계 초안, 2단계 설계, 병합 |
| 12/8 | 3단계 개발 (프로그램 → 검수 요청 → 웹), 4단계 검수를 나눠서 |
| 12/9 오전 | devnet 시연 리허설, 영상 촬영, 거래 링크 수집, `/hackathon-check`, 제출 |

시간이 모자라면 시연 6과 별도 검증부터 발표의 로드맵으로 보낸다 (가이드라인 §5 원칙 6).
