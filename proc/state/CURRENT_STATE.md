# 현재 상태

> 통합 담당만 고친다 (메인 폴더, 병합 뒤). 작업 브랜치의 에이전트는 이 파일을 고치지 말고 `proc/state/handoffs/`에 새 파일을 만든다 (AGENTS.md "멀티 에이전트 협업" 절).

- 갱신: 2026-12-07 (Claude, 메인 폴더)
- 예선 제출: **2026-12-09** (D-2)
- 흐름: [agent_workflow.md](../spec/work-rules/agent_workflow.md) — Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수)
- 넘기는 방식: 수동(기본) 또는 Orca 오케스트레이션(선택, §4). 단계별 지시서: [`proc/plan/orchestration/`](../plan/orchestration/)

## 지금 단계
**0단계 (개발 환경)** → 다음은 1단계 Antigravity 구현 초안

## 완료
- 명세를 해커톤 PRD 기준으로 맞춤 ([ADR-011](../spec/decisions/ADR-011_PRD기준_데모범위_재정의.md), 커밋 `755a5f3`)
- Orca 협업 구성: `orca.yaml`, `scripts/worktree-setup.sh`, `scripts/board.sh`, `/cross-review`, `/session-handoff`, 이 파일
- Claude Design 다이어그램을 저장소로 옮김: [claude_design/](../spec/architecture/claude_design/README.md) (PRD 기준 3장 + PRD 이전 6장, 글자판 `board_text.md`)

## 막힌 것
- **WSL에 Solana 개발 도구가 없다** (2026-12-07 확인): Rust(`cargo`), Solana CLI, Anchor, Surfpool 모두 없음. 있는 것: Node(`/usr/bin/node`), bun·uv(`~/.local/bin`). 설치 전에는 프로그램을 빌드·테스트할 수 없다.
- 코드 없음 (`src/` 비어 있음)

## 다음 할 일
1. 0단계: Rust, Solana CLI, Anchor, Surfpool 설치, devnet SOL 확보 ([tech_stack](../spec/architecture/tech_stack.md))
2. 1단계: Antigravity가 `antigravity/draft` 작업대에서 구현 초안 작성
3. 2단계: Claude가 설계 도면 작성

## 정하지 않은 것 (구현에 영향)
- Q-25 보상 없는 결제를 별도 명령으로 둘지, 계정 자리값을 누가 낼지
- Q-26 가게 B의 시연 역할
- 주문 만료 시간 값
- [open_questions](../spec/decisions/open_questions.md)
