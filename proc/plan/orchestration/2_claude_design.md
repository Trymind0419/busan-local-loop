2단계: 데모 설계 도면 작성 (Claude)

## 목표
1단계 구현 초안과 명세를 바탕으로, 개발자가 이 문서만 보고 프로그램·API·화면을 만들 수 있는 **설계 도면**을 쓴다. 코드는 쓰지 않는다.

## 먼저 읽을 것
1. `CLAUDE.md`, `proc/state/CURRENT_STATE.md`, `proc/spec/work-rules/agent_workflow.md` §2.2
2. `proc/plan/2026-12-07_구현초안.md` 와 1단계 인수인계 파일 (`proc/state/handoffs/*_antigravity_draft.md`)
3. `proc/spec/prd_hackathon.md`, `proc/spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md`, `proc/spec/rules/settlement_rules.md`, `proc/spec/FSD/seed_data.md`, `proc/spec/user-flow/scenarios.md`, `proc/spec/architecture/data_model.md`
4. 기존 다이어그램: `proc/spec/architecture/claude_design/README.md`와 `1_prd_simple/board_text.md`. `diagrams.md`의 구성도·순서도는 이 보드와 맞춘다. `2_full_pre_prd`(PRD 이전)의 수수료 대납·포인트 사용·환불은 가져오지 않는다

## 만들 것
- `proc/spec/architecture/onchain_program.md`: 계정(PDA 시드, 필드, 크기), 명령(`init_config`, `deposit`, `pay`(`expect_reward` 포함), `withdraw`)의 인자·서명자·검사 순서·토큰 이동, 오류 코드, 광고비 계산 `floor(결제액×10%)`(건당 상한 없음, 첫 방문·재방문 코스 결제 동일 적용, ADR-012) · 40/20/40 · 내림·잔여분 플랫폼
- `proc/spec/api/` 아래: 주문 생성·조회 API, Solana Pay transaction request(GET/POST) 계약, 서버의 코스 정보 서명 형식
- `proc/spec/architecture/diagrams.md`: 구성도, 결제 거래 순서도, 주문 상태 전이 (mermaid)
- 설계 중 내린 추가 결정이 있으면 `proc/spec/decisions/ADR-0NN_*.md`. 1단계 질문 목록에 답한다

## 지킬 것
- 고칠 수 있는 곳: 위 파일들, 바뀐 결정에 맞춰 `proc/spec/` 관련 문서, 인수인계 파일
- PRD 범위를 넘지 않는다. 포인트 사용·수수료 대납·NFT·환불은 후속 (ADR-011)
- 시간 상한 2~3시간

## 끝낼 때
1. 자기 브랜치에 커밋 (본문에 what/why/next)
2. `proc/state/handoffs/2026-12-07_claude_design.md` 작성 (`/session-handoff`)
3. 보고 본문에 만든 문서 목록, 새 ADR, 남은 질문, 브랜치 이름

## 끝난 증거
seed_data §4의 시연 1~6을 설계 문서의 계정·명령만으로 설명할 수 있다 (인수인계 파일에 시연별로 한 줄씩 대응을 적는다).
