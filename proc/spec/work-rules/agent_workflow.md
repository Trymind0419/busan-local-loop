# 멀티 에이전트 작업 흐름 (Orca)

2026-12-07 유저 결정: 구현부터는 Orca에서 **Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수)** 순서로 진행한다.

- 에이전트끼리 대화 기억을 공유하지 않는다. **앞 단계의 결과는 파일과 git 브랜치로만 넘긴다.** 다음 에이전트는 그 파일을 먼저 읽는다.
- 단계를 넘기는 방법은 두 가지다. **기본은 수동**: 오너(또는 통합 담당)가 단계마다 작업대를 만들고 지시한다. **선택: Orca 오케스트레이션(실험 기능)**: 지휘 에이전트가 단계별 작업 에이전트를 띄우고 보고를 받는다 (§4). 어느 쪽이든 결과는 같은 파일로 넘긴다.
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
| `proc/spec/architecture/onchain_program.md` | 계정(PDA 시드, 필드, 크기), 명령(인자, 서명자, 검사 순서, 토큰 이동), 오류 코드, 광고비 계산(`floor(결제액 × 10%)`, 건당 상한 없음, 40/20/40 내림·잔여분 플랫폼 — ADR-012) |
| `proc/spec/api/` | 주문 생성·조회 API, Solana Pay transaction request(GET/POST) 계약, 서버의 코스 정보 서명 형식 |
| `proc/spec/architecture/diagrams.md` | 구성도, 결제 거래 순서도, 주문 상태 전이 (mermaid) |
| `proc/spec/decisions/ADR-0NN_*.md` | 설계 중 내린 결정. 예: 보상 없는 결제를 별도 명령으로 둘지 (Q-25) |
- 화면 목록은 [features.md](../FSD/features.md) §1 Must와 §4를 그대로 쓴다. 바꿀 때만 고친다.
- 기존 다이어그램(Claude Design 보드)은 [claude_design/](../architecture/claude_design/README.md)에 있다. 최신 도면은 [diagrams.md](../architecture/diagrams.md)다. `1_prd_simple` 보드는 모양·흐름 참고용이고 숫자는 ADR-012 이전(건당 상한 3,000·재방문 0원·회수 97,000)이라 쓰지 않는다. `2_full_pre_prd`는 PRD 이전이라 참고만 한다.
- 시간 상한: 2~3시간

### 2.3 Claude — 개발 순서
1. `claude/program`: [onchain_program §11](../architecture/onchain_program.md)의 순서. 명령 5개(`init_config`·`register_creator`·`deposit`·`pay`·`withdraw`) + `src/shared/` + 시드 스크립트 3개 + 필수 테스트 3줄 (Surfpool)
2. devnet 배포, 결제 토큰 발행, 시드 데이터 등록
3. `claude/web`: 가게 주문 화면·QR → 관광객 결제 화면 → 시연용 정산 내역 → 코스 목록·추천
- 1이 끝나면 인수인계 파일을 쓰고 **바로 Codex 검수를 요청**한다. Claude는 그동안 3을 진행한다 (검수를 마지막 한 번으로 미루지 않는다).

### 2.4 Codex — 검수 기준 (`/cross-review`)
- 명세 일치: PRD, [settlement_rules](../rules/settlement_rules.md), [seed_data §4](../FSD/seed_data.md)의 숫자 (12,345 → 1,234 → 493 / 246 / 495 포함)
- 온체인 보안: 서명자 검사, PDA 시드·bump, 계정 소유자·mint 검사, 금액 오버플로, 플랫폼 키 인출 거절, 같은 주문 재결제 거절, 만료 검사
- 한 거래 원자성: 어느 단계든 실패하면 잔액·기록이 바뀌지 않는다
- 테스트가 실제로 돌고 통과하는지: [onchain_program §11.2](../architecture/onchain_program.md)의 순서(`localnet:up` → `program:build` → `program:deploy` → `seed:token` → `seed:onchain` → `test:unit`·`test:scenario`). `anchor test`는 쓰지 않는다 (이 PC에서 내장 Surfpool이 실패, ADR-013)

## 3. 일정 (권장, D-2 기준)

| 때 | 할 일 |
|---|---|
| 12/7 | 0단계 환경, 1단계 초안, 2단계 설계, 병합 |
| 12/8 | 3단계 개발 (프로그램 → 검수 요청 → 웹), 4단계 검수를 나눠서 |
| 12/9 오전 | devnet 시연 리허설, 영상 촬영, 거래 링크 수집, `/hackathon-check`, 제출 |

시간이 모자라면 시연 6과 별도 검증부터 발표의 로드맵으로 보낸다 (가이드라인 §5 원칙 6).

## 4. 오케스트레이션 (선택, Orca 실험 기능)

근거: Orca 앱의 오케스트레이션 안내서(`orca skills get orchestration --full`, Orca 1.4.294에서 2026-12-07 확인)와 [Orca 문서](https://orca.dev/docs/cli/orchestration). Orca는 "A가 끝나면 B"를 자동으로 잇지 않는다. 대신 **지휘 에이전트**가 단계마다 작업 에이전트(worker)를 띄우고, 작업 에이전트가 `worker_done`으로 보고하면 Orca가 지휘자를 깨운다.

### 4.1 전제
- Orca Settings → Experimental에서 orchestration을 켠다. (문서에 "패널과 스위치가 일시적으로 안 보일 수 있다"는 안내가 있다. 안 보이면 수동 방식으로 간다.)
- 오케스트레이션 명령은 **Orca 안의 터미널(또는 Orca 채팅)에서만** 된다. 밖에서 부르면 `no_active_sender_terminal` 오류가 난다.
- 처음 한 번 확인: `orca agent installed --json` (쓸 수 있는 에이전트 ID, 예: `claude`, `codex`, `antigravity`), `orca project setups --environment local --json` (이 저장소가 `ready`인지). 프로젝트가 WSL에 있으므로 이 확인이 실패하면 수동 방식으로 간다.
- 작업 에이전트의 권한 확인 창은 **사람만 허용할 수 있다.** 지휘자가 대신 허용하지 않는다.
- 오너 결정(2026-12-08): Claude 작업 에이전트는 권한 창 없이 진행한다. `.claude/settings.json`의 `permissions`가 모든 도구를 허용하고, 위험한 명령만 막는다(`sudo`, 홈·루트 `rm -rf`, `git push`·`reset --hard`·`clean`, mainnet 지정 `solana`). 이미 떠 있는 작업대에는 지휘자가 같은 설정을 `.claude/settings.local.json`(git 제외)으로 넣는다. 그래도 뜨는 창(셸의 별도 보안 경고)은 오너가 허용한다

### 4.2 역할
| 역할 | 누가 | 하는 일 | 하지 않는 일 |
|---|---|---|---|
| 지휘자 | 메인 폴더(`main`)의 Claude. 통합 담당을 겸한다 | Run 만들기, 단계별 작업 에이전트 시작, 보고 읽고 오너에게 요약, 오너 허락 뒤 `main` 병합, `CURRENT_STATE.md` 갱신, 다음 단계 시작 | 코드 작성, 작업 에이전트 대신 고치기, 권한 창 허용, 조회 반복(polling) |
| 작업 에이전트 | 단계별 Antigravity · Claude · Codex | 자기 작업대에서 일하고, 자기 브랜치에 커밋, 인수인계 파일 작성, `worker_done` 보고 | `main` 커밋, 다른 작업대 수정 |

### 4.3 지휘자의 순서
작업 지시서(spec)는 [`proc/plan/orchestration/`](../../plan/orchestration/)에 단계별로 미리 써 두었다. 지휘자는 이 파일을 `--spec-file`로 넘긴다 (여러 줄 글을 명령에 직접 쓰지 않는다).

```text
# 1) Run 만들기 (한 번)
orca orchestration run-create --environment local --objective "부산 해커톤 데모: 초안 → 설계 → 개발 → 검수"

# 2) 단계 시작 (예: 1단계). 작업대는 새로 만든다 (orca.yaml의 setup 실행)
orca orchestration worker-start --environment local --spec-file proc/plan/orchestration/1_antigravity_draft.md --worktree new-child --name antigravity-draft --agent antigravity --setup run

# 3) 시작한 뒤에는 차례를 끝낸다. Orca가 보고 때 지휘자를 깨운다.
```

깨어났을 때:
1. 보고(`worker_done`)의 요약과 인수인계 파일을 읽는다. 파일은 작업 에이전트의 브랜치에 있다: `git show <브랜치>:proc/state/handoffs/<파일>`.
2. 오너에게 결과를 짧게 알리고 **`main`에 합쳐도 되는지 묻는다.** 허락받으면 합치고 `CURRENT_STATE.md`를 고친다.
3. 다음 단계 지시서로 새 작업 에이전트를 시작한다. 단계 사이에 작업 의존(`--deps`)을 걸지 않는다. 앞 단계 결과가 좋을 때만 다음 단계로 가야 하므로, 지휘자가 보고를 읽고 직접 시작한다 (안내서 권장).
4. 검수 결과가 REJECT면 고칠 내용을 **원래 작성자에게** 보낸다: `orca orchestration send --to dispatch:<작성자 dispatch_id> --subject "검수 수정" --body-file <파일>`. 끝난 작업 에이전트도 이 메시지로 다시 열린다.

| 단계 | 지시서 | `--agent` | `--name` |
|---|---|---|---|
| 1 초안 | `1_antigravity_draft.md` | `antigravity` | `antigravity-draft` |
| 2 설계 | `2_claude_design.md` | `claude` | `claude-design` |
| 3a 프로그램 | `3a_claude_program.md` | `claude` | `claude-program` |
| 3b 웹 | `3b_claude_web.md` | `claude` | `claude-web` |
| 4 검수 | `4_codex_review.md` (대상 브랜치를 본문에 적어 보낸다) | `codex` | `codex-review-<대상>` |

- 3a가 끝나 `main`에 합쳐지면 **3b와 4(프로그램 검수)를 동시에** 시작할 수 있다. 서로 다른 파일을 고치기 때문이다. 동시에 시작할 때는 안내서의 "parallel-start" 방식(한 셸 명령에서 함께 시작)을 따른다.
- 작업 에이전트의 브랜치 이름은 Orca가 정한다. 작업 에이전트는 실제 브랜치 이름을 인수인계 파일에 적는다.

### 4.4 하지 않는 것 (안내서의 금지 사항)
- 보고를 기다리며 `check`를 반복하거나 감시 스크립트를 돌리지 않는다. Orca가 깨운다.
- 작업 에이전트의 터미널에 직접 입력하거나 화면을 읽어 상태를 판단하지 않는다. 지시는 `send`, 출력 확인은 `worker-read --dispatch <id>`.
- `worker-start`가 실패하면 같은 명령을 다시 돌리지 않는다. 출력된 안내(`failedStage`, `next`)만 따르고, 모르면 오너에게 알린다.
- 응답이 없다는 것만으로 작업 에이전트가 끝났다고 판단하지 않는다 (`worker-show`로 확인). `orchestration reset`은 오너가 요청할 때만.
- 오케스트레이션이 어느 단계에서든 막히면 **그 단계부터 수동 방식으로 바꾼다.** 결과 파일과 브랜치 규칙이 같으므로 이어서 할 수 있다.

