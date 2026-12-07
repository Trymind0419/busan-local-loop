1단계: 부산 해커톤 데모 구현 초안 작성 (Antigravity)

## 목표
2026-12-09 예선 제출용 솔라나 devnet 데모를 만들기 위한 **구현 초안**을 쓴다. 코드는 쓰지 않는다.

## 먼저 읽을 것 (이 순서로)
1. `AGENTS.md` (특히 "멀티 에이전트 협업" 절)
2. `proc/state/CURRENT_STATE.md`
3. `proc/spec/work-rules/agent_workflow.md` §2.1
4. `proc/spec/hackathon_guideline.md`, `proc/spec/prd_hackathon.md`
5. `proc/spec/` 나머지 (rules/settlement_rules.md, FSD/features.md, FSD/seed_data.md, user-flow/scenarios.md, architecture/, decisions/)
6. 다이어그램: `proc/spec/architecture/claude_design/README.md` → `1_prd_simple/board_text.md` (결제 흐름·구조·시연 순서). `2_full_pre_prd`는 PRD 이전이라 참고만

## 만들 것
`proc/plan/2026-12-07_구현초안.md` (한국어) 에 다음을 모두 쓴다.
- 폴더 구조 제안 (`src/` 아래 Anchor 프로그램, Next.js 웹, 공용 코드의 위치)
- 모듈 나누기와 의존 순서
- 작업 순서: 시연 1·2·4·5가 먼저 끝까지 돌게, 그다음 시연 3, 마지막에 시연 6과 별도 검증 (seed_data §4·§6)
- 막힐 곳과 위험 (Phantom의 devnet Solana Pay QR, Token-2022 계정 처리, 한 거래 크기, Surfpool 사용법 등)과 대안
- 명세끼리 어긋나거나 빠진 곳은 **명세를 고치지 말고** "질문" 목록으로 남긴다

## 지킬 것
- 고칠 수 있는 파일: `proc/plan/2026-12-07_구현초안.md`, `proc/state/handoffs/2026-12-07_antigravity_draft.md` 두 개뿐
- `proc/spec/`, `input/`, `main` 브랜치는 고치지 않는다
- 시간 상한 1~2시간. 범위는 PRD를 넘지 않는다 (마감 2026-12-09)

## 끝낼 때
1. 위 두 파일을 자기 브랜치에 커밋한다
2. 인수인계 파일에 실제 브랜치 이름, 한 것, 질문 목록, 다음 단계(Claude 설계)에 줄 말을 적는다
3. 보고 본문에 초안 파일 경로, 인수인계 파일 경로, 브랜치 이름, 질문 개수를 적는다

## 끝난 증거
초안 파일에 위 다섯 항목이 모두 있고, 커밋되어 있다.
