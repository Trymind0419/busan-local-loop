4단계: 교차 검수 (Codex)

## 대상
지휘자가 이 지시서를 보낼 때 아래 한 줄을 채운다 (비어 있으면 `ask`로 묻는다).
- 검수할 브랜치: 〔예: claude-program 작업대의 브랜치〕

## 목표
다른 에이전트(Claude)가 쓴 브랜치를 `/cross-review` 스킬로 독립 검수한다. **코드를 고치지 않는다.**

## 먼저 읽을 것
1. `AGENTS.md` "멀티 에이전트 협업" 절, `.agents/skills/cross-review/SKILL.md`
2. 대상 브랜치의 인수인계 파일 (`git show <대상 브랜치>:proc/state/handoffs/...`)
3. `proc/spec/prd_hackathon.md`, `proc/spec/rules/settlement_rules.md`, `proc/spec/FSD/seed_data.md`, `proc/spec/architecture/onchain_program.md`

## 할 일
1. `git diff main...<대상 브랜치>`로 바뀐 내용을 본다
2. 검수 기준 네 가지(명세 일치, 온체인 보안, 한 거래 원자성, 실행·테스트)로 본다. 테스트는 직접 돌린다
3. 결과를 `proc/state/handoffs/2026-12-07_codex_review-<대상>.md`에 쓴다: 🔴 치명적 결함(`파일:줄` + 고치는 방법) / 🟡 개선 권장 / 🟢 최종 판정 PASS 또는 REJECT

## 지킬 것
- 대상 브랜치와 다른 작업대의 파일을 고치지 않는다. 자기 작업대에서는 검수 결과 파일만 만든다
- 현황판 등록이 권한 문제로 실패하면(종료코드 3) 검수 결과 파일 맨 위에 그 사실을 적는다

## 끝낼 때
1. 검수 결과 파일을 자기 브랜치에 커밋
2. 보고 본문에 최종 판정(PASS/REJECT), 🔴 개수와 한 줄 요약, 검수 결과 파일 경로. 판정이 REJECT여도 검수를 끝냈다면 보고 결과는 succeeded다
