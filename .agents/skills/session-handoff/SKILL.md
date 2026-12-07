---
name: session-handoff
description: 작업을 끝내거나 다음 에이전트에게 넘길 때 인수인계 파일을 쓴다. "인수인계 정리해줘", "오늘 작업 마감해줘", "세션 정리해줘", "바통 터치", "다음 단계로 넘겨줘" 등의 요청 시 사용.
argument-hint: "[메모, 선택]"
---

# 인수인계 (`session-handoff`)

다음 에이전트(Antigravity · Claude · Codex)가 대화 기억 없이 파일만 보고 이어서 일할 수 있게 지금 상태를 남긴다. 흐름은 [agent_workflow.md](../../../proc/spec/work-rules/agent_workflow.md)를 따른다.

## 어느 경우인가
- **작업 브랜치** (`git branch --show-current`가 `main`이 아님): A 경로
- **메인 폴더에서 혼자 작업** (통합 담당 포함): B 경로

## 순서
1. `git status`로 남은 변경을 확인한다. 테스트가 있으면 돌려서 결과를 적는다 (실패하면 실패했다고 적는다).
2. 인수인계를 쓴다 (한국어).
   - **A 경로**: `proc/state/handoffs/YYYY-MM-DD_<agent>_<task>.md`를 **새로** 만든다. `CURRENT_STATE.md`는 고치지 않는다.
   - **B 경로**: `proc/state/CURRENT_STATE.md`를 직접 고친다. 아직 반영하지 않은 `proc/state/handoffs/*.md`가 있으면 함께 반영한다.
3. 인수인계 파일 형식:
   ```
   # <작업> 인수인계
   - 날짜·에이전트·브랜치:
   - 단계: (agent_workflow.md의 0~4 중)
   ## 한 것 (바뀐 파일 경로)
   ## 못 한 것
   ## 다음 에이전트가 할 일 (1~3개)
   ## 함정·결정 (관련 ADR, 버린 방법)
   ## 확인 방법 (실행할 명령, 기대 결과)
   ```
4. 현황판 해제 (A 경로): `bash scripts/board.sh release`
5. 커밋 메시지를 제안한다 (자기 브랜치에만): 짧은 제목 + 본문 `what:` · `why:` · `tried:` · `next:`.
6. 오너에게 한국어로 알린다: 무엇을 넘겼는지, 다음은 어느 에이전트가 무엇을 하는지 (코드를 썼다면 검수는 다른 에이전트가 `/cross-review`), `main` 병합이 필요한지. 마지막에 쉬운 말 3줄과 비유 하나.
