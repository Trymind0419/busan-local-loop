
# SPARK + IPO

SPARK(Spec, Plan, Archive, Research, Knowhow) 명령 처리 규칙 체계와 IPO(Input, Proc, Output) 데이터 처리 흐름을 결합한 AI Agentic 만능 명령 및 데이터 처리 시스템이다.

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



## 멀티 에이전트 협업 (Orca)

구현은 Orca에서 Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수) 순서로 진행한다. 흐름과 산출물: [`proc/spec/work-rules/agent_workflow.md`](proc/spec/work-rules/agent_workflow.md). 공통 규칙의 원본은 [`AGENTS.md`](AGENTS.md)의 "멀티 에이전트 협업" 절이며, Claude도 그 규칙을 따른다. 핵심:

- 시작할 때 `proc/state/CURRENT_STATE.md` → `agent_workflow.md` → 앞 단계의 `proc/state/handoffs/` 파일을 읽는다. 다른 에이전트의 결과는 대화가 아니라 파일로만 받는다.
- 작업대 하나 = 작업 하나. 브랜치는 `claude/<task>`. 다른 작업대·메인 폴더의 파일을 고치지 않는다.
- 여러 파일을 고치기 전에 `AGENT_NAME=claude bash scripts/board.sh claim "<작업>" <경로…>`, 끝낼 때 `release`. 겹치면 시작하지 말고 오너에게 알린다.
- 동작·구조·계약을 바꾸는 결정은 코드보다 먼저 ADR로 남긴다.
- 끝낼 때 `/session-handoff`로 `proc/state/handoffs/YYYY-MM-DD_claude_<task>.md`를 새로 만든다. 작업 브랜치에서 `CURRENT_STATE.md`는 고치지 않는다.
- 자기가 쓴 코드는 스스로 `/cross-review`하지 않는다. Codex에게 검수를 넘긴다.
- `main` 병합은 통합 담당만, 오너가 허락한 뒤에만 한다.
- 오케스트레이션의 **지휘자**(메인 폴더의 Claude)라면 `agent_workflow.md` §4를 따른다: 단계 지시서는 `proc/plan/orchestration/`, 작업 에이전트를 시작한 뒤 차례를 끝내고, 보고를 받으면 오너에게 병합 허락을 묻는다. 코드를 직접 쓰거나 권한 창을 대신 허용하지 않는다.
- **작업 에이전트**로 시작됐다면(Task·Dispatch ID가 있는 지시) 지시서의 "끝낼 때"를 따른다.


## Agent Skills

Agent Skills 오픈 표준(agentskills.io) 기반. 위치: `.claude/skills/<name>/SKILL.md`

| 스킬 | 설명 |
|------|------|
| `/init-project` | 유저 의도에 맞춰 카테고리(웹앱기초(기본값)/웹앱고급/모바일앱/데스크톱앱/3D·2D 게임) 또는 일반 Node 프로젝트로 폴더구조·기술스택 초기화 |
| `/create-spec` | 명세(Spec)를 `proc/spec/`에 항목별 문서로 작성 |
| `/update-plan` | `proc/plan/`에 작업 계획 생성/업데이트 |
| `/update-spec` | 명세·업무규칙 변경 시 `proc/spec/` 문서 업데이트 (FSD/rules/architecture/nfr/user-flow/api/work-rules/decisions + ADR) |
| `/update-research` | 사전 조사·연구 문서를 `proc/research/`에 작성 |
| `/hackathon-check` | 기획·명세·계획·제출물을 해커톤 가이드라인 기준으로 점검 (심사 기준별 판정, 벗어난 지점, 고칠 것) |
| `/cross-review` | 다른 에이전트가 쓴 브랜치를 독립 검수 (자기가 쓴 코드에는 쓰지 않는다) |
| `/session-handoff` | 작업을 끝내거나 넘길 때 인수인계 파일 작성, 현황판 해제 |
