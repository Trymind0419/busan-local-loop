# Hooks — 프롬프트 자동 기록 (Claude · Codex · Gemini 공용)

유저가 프롬프트를 입력할 때마다 내용을 `proc/archive/prompts/YYYY-MM-DD.md` 에 자동 기록합니다.
**스크립트는 `.agents/hooks/log_user_input.py` 딱 하나**이고, 세 에이전트 설정이 모두 이 파일을 가리킵니다.
(에이전트마다 복사본을 두면 한쪽만 고쳐지는 버그가 생기므로 복사본을 만들지 마세요.)

## 실행 방식

```text
uv run -q --no-project --python 3.14 python -I .agents/hooks/log_user_input.py --agent <claude|codex|gemini>
```

- **Python 3.14**: 2026-12 기준 bugfix 지원 중인 가장 성숙한 최신 계열 (지원 종료 2030-10). uv 가 설치된 3.14 를 찾아 실행하고, 없으면 자동으로 받아 옵니다.
- 스크립트는 표준 라이브러리만 쓰고 3.10 이상 문법만 사용하므로 3.10 ~ 3.15 어디서 돌려도 동작합니다.
- `python3` 같은 특정 명령 이름에 의존하지 않습니다 (Windows 에는 `python3` 명령이 없어서 예전 훅이 조용히 실패했습니다).
- `-I`(격리 모드): 환경변수·사용자 패키지·같은 폴더의 동명 모듈에 영향받지 않습니다.
- 한글: 입력을 바이트로 읽어 UTF-8 로 직접 해석하므로 Windows 콘솔 코드페이지(cp949)와 무관하게 보존됩니다.
- 로그 위치: 스크립트가 자기 파일 위치로 프로젝트 루트를 정합니다. 병렬 작업대(`.worktrees/<이름>`, `.claude/worktrees/<이름>`)에서 입력한 것도 메인 프로젝트 로그에 모입니다.
- 기록 형식: `## HH:MM:SS | 에이전트 | session: 앞8자리` + 프롬프트 본문
- 로깅이 실패해도 에이전트 실행은 막지 않습니다 (항상 정상 종료).

## 에이전트별 설정

| 에이전트 | 설정 파일 | 이벤트 | `--agent` | 출력 |
|---|---|---|---|---|
| Claude Code | `.claude/settings.json` | `UserPromptSubmit` | `claude` | 없음 (Claude 는 훅 출력을 대화 맥락에 넣기 때문) |
| Codex CLI | `.codex/config.toml` | `UserPromptSubmit` | `codex` | 없음 |
| Gemini CLI | `.gemini/settings.json` | `BeforeAgent` | `gemini` | `{}` (JSON 응답) |

Claude Code 는 경로에 `${CLAUDE_PROJECT_DIR}` 를 쓰고, Codex·Gemini 는 저장소 루트 기준 상대경로를 씁니다.

## 동작 확인

1. 에이전트에게 프롬프트를 한 번 입력합니다.
2. `proc/archive/prompts/<오늘날짜>.md` 에 `## HH:MM:SS | claude | session: ...` 항목이 생겼는지 봅니다.
3. 안 생기면:
   - 터미널에서 `uv --version` 과 `uv python find 3.14` 로 uv·Python 3.14 를 확인
   - 설정을 다시 읽도록 에이전트 재시작

## 이전 방식 (2026-12-02 교체)

예전에는 `.claude/hooks/*.sh·*.ps1`, `.codex/hooks/*`·`.codex/hooks.json`(절대경로 하드코딩), `.gemini/hooks/*.cjs` 에 에이전트별 복사본이 있었고,
Claude 용 `.sh` 가 Windows 에 없는 `python3` 명령에 의존해 기록이 한 번도 남지 않았습니다.
원본은 `proc/archive/deprecated/2026-12-02_hooks-backup/` 에 보관돼 있습니다.
