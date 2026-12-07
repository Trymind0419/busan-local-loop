3a단계: 광고비 금고 프로그램 개발 (Claude)

## 목표
설계 도면대로 Anchor 프로그램과 테스트를 만들고 devnet에 배포한다. 웹 화면은 3b단계에서 한다.

## 먼저 읽을 것
1. `CLAUDE.md`, `proc/state/CURRENT_STATE.md`, `proc/spec/work-rules/agent_workflow.md` §2.3
2. `proc/spec/architecture/onchain_program.md`, `proc/spec/architecture/diagrams.md`, 2단계 인수인계 파일
3. `proc/spec/FSD/seed_data.md` §4·§5·§6 (기대 숫자 — ADR-012 반영: 재방문 코스 결제 5,000에도 광고비 500 배분, 금고 96,500, 건당 상한 없음)

## 만들 것 (이 순서로, 하나가 돌면 커밋)
1. 결제 토큰(Token-2022, 소수점 0) 발행 스크립트
2. `deposit` → `pay`(가게 입금·금고 차감·40/20/40 배분·방문 기록·주문 완료를 한 명령으로) → `withdraw`(가게 서명만, 플랫폼 키 거절)
3. 같은 주문 ID 재결제 거절, 주문 만료·금액·가게 불일치 거절
4. 예산 부족 시 보상 거래 실패, 보상 없는 결제
5. 테스트: seed_data §4 시연 1~5의 숫자(100,000 → 97,000 → 96,500 → 0, 누적 1,400/700/1,400)와 §6 별도 검증, 12,345 → 1,234 → 493/246/495 및 50,000 → 5,000(상한 없음) 계산
6. devnet 배포, 프로그램 주소와 토큰 주소 기록

## 지킬 것
- 담당 경로 등록: `AGENT_NAME=claude bash scripts/board.sh claim "금고 프로그램" src/program` (실제 경로는 설계에 맞춘다)
- 고칠 수 있는 곳: `src/` 아래 프로그램·스크립트·테스트, 인수인계 파일. 설계와 다르게 만들어야 하면 먼저 ADR을 쓴다
- 키 파일(`.keys/`, `*-keypair.json`)과 `.env*`는 커밋하지 않는다
- WSL에 Rust·Solana CLI·Anchor·Surfpool이 없으면 설치하지 말고 바로 `ask`로 지휘자에게 알린다 (0단계 미완료)

## 끝낼 때
1. 테스트 결과(명령과 통과 개수)를 인수인계 파일 `proc/state/handoffs/2026-12-07_claude_program.md`에 적는다
2. `bash scripts/board.sh release`
3. 보고 본문에 브랜치 이름, 테스트 결과, devnet 프로그램 주소, 못 한 것

## 끝난 증거
테스트가 실제로 돌아 통과하고, devnet에서 시연 2의 거래 링크 하나가 있다.
