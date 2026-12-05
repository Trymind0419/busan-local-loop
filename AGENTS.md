
# SPARK + IPO

SPARK(Spec, Plan, Archive, Research, Knowhow) 명령 처리 규칙 체계와 IPO(Input, Proc, Output) 데이터 처리 흐름을 결합한 AI Agentic 만능 명령 및 데이터 처리 시스템이다.

이 문서(`AGENTS.md`)는 **Codex CLI · Gemini CLI · Antigravity 2.0 · Antigravity CLI**용 프로젝트 지침이다. Claude Code는 별도의 [`CLAUDE.md`](CLAUDE.md)를 읽는다.

### SPARK — 명령 처리 규칙
```
proc/
├── spec/       # S — 설계 명세
├── plan/       # P — 작업 계획 (간결한 작업 메모)
├── archive/    # A — 비활성 문서 (AI 열람 금지)
├── research/   # R — AI 조사·분석 결과
└── knowhow/    # K — 재사용 프롬프트 (AI 열람 금지)
```

### IPO — 데이터 처리 흐름
```
project/
├── input/              # I — 입력 데이터, 참고 데이터
├── proc/               # P — 명령 처리 규칙
├── output/             # O — 출력 데이터
├── data/               # 개발용 영구 데이터 (SQLite 등)
└── src/                # 소스 코드
```

---

## 규칙
- 복잡한 작업 요청 시 `proc/plan/`에 계획 문서를 작성하고, 업데이트하면서 개발한다
- 명세가 변경되면 `proc/spec/`의 관련 문서를 업데이트한다
- 사전 조사가 필요하면 `proc/research/`에 리서치 문서를 작성한다
- `input/`은 명시적 지시 없이 수정하지 않는다
- SQLite와 프로젝트 개발용 영구 데이터는 `data/`에 저장한다
- `proc/archive/`는 명시적 지시 없이 열람하지 않는다
- `proc/knowhow/`는 명시적 지시 없이 열람하지 않는다
- 기술 스택·프로젝트 유형은 유저 지시 또는 `input/`·`proc/spec/`을 따른다. 명시되지 않았으면 임의로 정하지 말고 유저에게 확인한다 (웹·모바일(React Native)·데스크탑(Electron)·데이터처리(Node/Python)·라이브러리 등 무엇이든 될 수 있다)


## 최상위 기준 — 부산 블록체인 해커톤 2026

이 프로젝트는 부산 블록체인 해커톤 2026(솔라나 재단 × DB증권) 출전작이다. 기획·명세·계획·구현·발표 자료는 모두 [`proc/spec/hackathon_guideline.md`](proc/spec/hackathon_guideline.md)를 기준으로 한다.

- 출전 트랙: **Solana Venture** / 대상 지역: **부산** (확정, [ADR-006](proc/spec/decisions/ADR-006_출전트랙_SolanaVenture_부산.md))

- 요청이나 결정이 가이드라인과 어긋나면 진행하기 전에 어긋나는 지점과 심사에 미칠 영향을 유저에게 알린다
- 마감: 예선 제출 **2026-12-09**, 데모데이 **2026-12-15** (BIFC TWO). 마감까지 끝낼 수 없는 범위는 제안하지 않는다
- 심사가 보는 것: 실제 사업화·투자 가능성, 끝까지 돌아가는 테스트넷 데모, 솔라나가 꼭 필요한 이유, 부산과의 연결
- 숫자와 출처로 말한다. 규제·법률은 단정하지 않고 "검토 필요"로 표시한다
- 기획을 크게 바꾸거나 제출물(소개, 소개서, 링크, 영상)을 만든 뒤에는 `/hackathon-check`로 점검한다
- 새 공지(디스코드 등)나 정보가 들어오면 가이드라인을 먼저 고친다


## Agent Skills

스킬은 **`.agents/skills/<name>/SKILL.md`** 에 정의한다 (agentskills.io 오픈 표준). Codex CLI 와 Gemini CLI 가 이 위치를 자동 인식한다 — 저장소에 포함되며 별도 설치가 필요 없다.

| 플랫폼 | 스킬 위치 | 호출 방식 |
|--------|-----------|-----------|
| Codex CLI | `.agents/skills/<name>/SKILL.md` | `/skills` 또는 `$` 멘션, 설명(description) 일치 시 자동 호출 |
| Gemini CLI | `.agents/skills/<name>/SKILL.md` | `/<name>` 또는 자연어 트리거 |

> Claude Code 의 스킬은 별도 위치 `.claude/skills/<name>/SKILL.md` 에 있다 (Claude 는 `.agents/`를 읽지 않는다). Claude 측은 `CLAUDE.md` 참조.
> Codex 의 `~/.codex/prompts/` 커스텀 프롬프트는 저장소로 공유되지 않으므로 이 템플릿은 사용하지 않는다. 저장소 공유 스킬은 `.agents/skills/` 로 통일한다.

### 제공 스킬

| 스킬 | 설명 |
|------|------|
| `/init-project` | 유저 의도에 맞춰 카테고리(웹앱기초(기본값)/웹앱고급/모바일앱/데스크톱앱/3D·2D 게임) 또는 일반 Node 프로젝트로 폴더구조·기술스택 초기화 |
| `/create-spec` | 명세(Spec)를 `proc/spec/`에 항목별 문서로 작성 |
| `/update-plan` | `proc/plan/`에 작업 계획 생성/업데이트 |
| `/update-spec` | 명세·업무규칙 변경 시 `proc/spec/` 문서 업데이트 (FSD/rules/architecture/nfr/user-flow/api/work-rules/decisions 카테고리 + ADR 처리) |
| `/update-research` | 구현 전 사전 조사·연구 문서를 `proc/research/`에 작성 (방안 비교 + 권장안 + 구현 제안) |
| `/hackathon-check` | 기획·명세·계획·제출물을 해커톤 가이드라인 기준으로 점검 (심사 기준별 판정, 벗어난 지점, 고칠 것) |

스킬 추가/수정 시 두 위치(공용 `.agents/skills/`, Claude `.claude/skills/`)를 모두 동기화한다.


## Hooks — 프롬프트 로깅

유저 프롬프트는 입력 시점에 `proc/archive/prompts/YYYY-MM-DD.md` 로 자동 기록된다. 세 에이전트 모두 공용 Python 스크립트 하나(`.agents/hooks/log_user_input.py`)를 `uv run --python 3.14` 로 실행하며, 로그 위치는 스크립트 파일 위치로 정한다. 에이전트별 복사본을 만들지 않는다.

| 플랫폼 | 설정 파일 | 이벤트 |
|--------|-----------|--------|
| Codex CLI | `.codex/config.toml` | `UserPromptSubmit` |
| Gemini CLI | `.gemini/settings.json` | `BeforeAgent` |
| Claude Code | `.claude/settings.json` | `UserPromptSubmit` |

필요한 것: `uv` + Python 3.14 (uv 가 찾아 실행하고, 없으면 자동으로 받는다). 스크립트는 표준 라이브러리만 쓰며 Python 3.10 이상에서 모두 동작한다. 자세한 내용: `.agents/hooks/README.md`.

> Gemini CLI 는 기본적으로 `GEMINI.md` 를 읽으므로, 이 `AGENTS.md` 를 읽도록 `.gemini/settings.json` 의 `context.fileName` 에 `AGENTS.md` 를 지정해 두었다.
