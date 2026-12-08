# 현재 상태

> 통합 담당만 고친다 (메인 폴더, 병합 뒤). 작업 브랜치의 에이전트는 이 파일을 고치지 말고 `proc/state/handoffs/`에 새 파일을 만든다 (AGENTS.md "멀티 에이전트 협업" 절).

- 갱신: 2026-12-08 19:xx (오너 지시로 공개 전 전부 병합: 3c 디자인·4c 검수 기록·이미지 계획, README 교체)
- 예선 제출: **2026-12-09** (D-1)
- 흐름: [agent_workflow.md](../spec/work-rules/agent_workflow.md) — Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수)
- 넘기는 방식: 수동(기본) 또는 Orca 오케스트레이션(선택, §4). 단계별 지시서: [`proc/plan/orchestration/`](../plan/orchestration/)

## 지금 단계
**0~3c·3f단계 병합 완료** (3c는 4c 2차 재검수 🔴 1건이 남은 채 오너 지시로 병합) → **공개 저장소 올림** ([github.com/Trymind0419/busan-local-loop](https://github.com/Trymind0419/busan-local-loop)) → **촬영 · 제출**

## 완료
- **공개 저장소 (2026-12-08 19:14, 오너 지시)**: [github.com/Trymind0419/busan-local-loop](https://github.com/Trymind0419/busan-local-loop) (public, `main`만, 커밋 95개 = 로컬 `2ecc386`까지). 오너 요청으로 **공개용 사본에서만** 커밋 작성자 이메일을 GitHub noreply(`326389122+Trymind0419@users.noreply.github.com`)로, 문서 3곳의 로컬 사용자 경로·WSL 이름을 일반 표기로 바꿨다 (`git-filter-repo --mailmap --replace-text`). 로컬 기록은 그대로라 **GitHub의 커밋 번호는 문서 속 번호와 다르다**. 올리기 전 점검: 전체 기록에 개인 이메일·사용자 이름·실제 RPC 키·지갑 키 0건. **다시 올리기**: 로컬 main을 새 폴더로 clone → 같은 filter-repo 실행 (매핑 파일은 저장소 밖에서 만들고 쓴 뒤 지운다. 결과가 매번 같아 기존 GitHub 기록 위에 그대로 이어진다) → 오너가 직접 push (지휘자의 GitHub 공개·push는 자동 안전 검사가 막고, 프로젝트 설정도 `git push`를 막는다. filter-repo는 오너가 `.claude/settings.local.json`에 허용 규칙을 넣었다)
- **공개 전 병합 (2026-12-08 19시, 오너 지시 "지금 그대로 합쳐 공개")**: `Trymind0419/claude-brand`(3c 소개 홈페이지·브랜드 「로컬 루프」·시연 화면, 병합 `27b1966`), `codex-review-claude-brand`(4c 검수 기록 `b5cc6aa`), `antigravity-images`(이미지·스토리보드 계획 `0fec1fe`), ADR-018(`de5143e`). 3c 작업자가 끝내지 못하고 남긴 수정 5개 파일은 지휘자가 `0249330`으로 커밋했다 (**Codex 재검수 안 함**: 4c 2차 🔴 "이미 결제된 주문에서 새로 실행한 거절 확인이 연결 팝업을 열지 않는다"를 고치던 중). 병합 뒤 메인에서 typecheck·테스트 **80/80**·build 통과, 공유 데모(ll-web) 정상. README를 프로젝트 소개로 바꾸고 템플릿 소개는 `docs/SPARK_harness.md`로 (`4b4edeb`). 공개 전 점검: 전체 기록에 실제 RPC 키·지갑 키·`.env`·`.keys/`·프롬프트 기록 없음
- **3f 결제 막힘 팝업 + 4f 검수 PASS** (`Trymind0419/claude-web` `1cea001`~`831590c`, 병합 `6a8cc6b`, 검수 결과 병합 `0bfecdb`). 서버가 주문별 마지막 결제 시도를 SQLite `order_pay_attempts`에 기록하고 `GET /api/orders/{id}`에 `last_attempt`로 내보낸다 ([ADR-016](../spec/decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md)). 가게 QR 패널: 거절 팝업(오류 코드 18종 문구), 발급 상태 한 줄 "손님 휴대폰에 결제 내용이 떴어요", 발급 60초 뒤 미확인 팝업, https 아닌 QR 팝업. 관광객 웹 결제도 같은 팝업. Codex 검수 REJECT 2회(늦은 폴링 응답이 영수증을 되돌림 → 고친 뒤 첫 영수증 고정으로 거래 링크 누락) 끝에 최종 PASS. 타입 검사·테스트 **38**·빌드 통과, 메인에서 다시 확인. 병합 뒤 9100 서버 재시작, 거절 기록(`INSUFFICIENT_TOKEN`) 실측. [작성자 인수인계](handoffs/2026-12-08_claude_payblock.md) · [최종 확인](handoffs/2026-12-08_codex_confirm-claude-web-payblock.md)
- **4b 웹 교차 검수 — PASS**. 웹 브랜치 `Trymind0419/claude-web`의 `8ac2dcf` 기준으로 병합 차단 결함 0건. 데모 서명 접근 제한, 보상 조건 재승인, 플랫폼 공동 서명 검증, RPC 배치와 촬영용 거절 시뮬레이션을 확인했다. 빌드·타입 검사·웹 테스트 17개 통과. [최신 최종 확인](handoffs/2026-12-08_codex_confirm-claude-web-8ac2dcf.md) · [거절 확인 브라우저 재검수](handoffs/2026-12-08_codex_rereview-claude-web-f66dc8a.md)
- **3b 데모 웹** (`Trymind0419/claude-web`, `cd3bb21`~`8ac2dcf`). 가게·관광객·제작자 화면, Solana Pay QR·웹 결제, 스플릿 영수증과 성과 리포트를 반영했다. [작성자 인수인계](handoffs/2026-12-08_claude_web.md) · [수정·검증 기록](handoffs/2026-12-08_claude_web-fix.md)
- **4a Codex 교차 검수 — PASS** (브랜치 `Trymind0419/codex-review-program`, 커밋 `5704a0b`, Codex GPT-6.2-Sol xhigh): 🔴 0건. 로컬 Surfpool 시나리오 20/20, Rust 7/7, TS 26/26, SBPF v3 첫 결제 66,729 CU, 미확인이던 오류 `3010`·`3012`·`4100`·`2006`·`2003` 관측. devnet 거래 0건. 결과: [2026-12-08_codex_review-claude-program.md](handoffs/2026-12-08_codex_review-claude-program.md)
- **3a단계 광고비 금고 프로그램** (브랜치 `Trymind0419/claude-program` — Orca가 정한 이름, 커밋 `4a81e0c`~`464aef9`, 2026-12-08 `main` 병합 `68654e1`):
  - 프로그램 `src/anchor/` (명령 5개·오류 6000~6009), 공용 코드 `src/shared/` (IDL·PDA·정산·거래 조립·Token-2022 도구), 스크립트 `src/scripts/` (`seed:token`·`seed:onchain`·`demo:reset`), 테스트 `src/tests/`
  - 테스트: Rust 7 · TS 단위 26 · Surfpool 시나리오 **27** 모두 통과 (시나리오는 새 Surfpool에서만)
  - 보강 (오너 지시, 커밋 `d51fa98`, 2026-12-08 `main` 병합): 소스로만 적었던 오류 7종(`2003`·`2006`·`3010`·`3012`·`4100`·`Custom(1)` 시스템·Token-2022)을 Surfpool 시나리오에서 실측 — 코드·계정 이름 모두 명세 §5.1과 같아 프로그램 수정 없음. SBPF v3 `pay` 68,229 CU
  - **devnet**: 프로그램 `AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA` (업그레이드 권한 `platform`), 결제 토큰 `6bLEWhifWMSi8ahAJiwrD1vwmCUVsGbJM8o5HqRFWjZp`, Config `CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB`. 시드 완료(가게 A 100,000 · 관광객1 40,000 · 관광객2 20,000 · 가게 B 금고 50,000). 주소 전체: `src/shared/deployments/devnet.json`, Explorer 링크: 인수인계
  - 인수인계: [2026-12-08_claude_program.md](handoffs/2026-12-08_claude_program.md)
  - 지휘자가 작업대 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`을 메인 `.keys/`로 복사함
- **2단계 설계 도면** (브랜치 `claude/design`, 커밋 `13a7c10`·`7399f7c`·`0aa9d17`, 2026-12-08 `main` 병합):
  - 온체인: [onchain_program.md](../spec/architecture/onchain_program.md) — PDA 6종 + 토큰 계정 3종, 명령 **5개**(`init_config`·`register_creator`·`deposit`·`pay`·`withdraw`), 오류 `6000~6009`, 시드·리셋 스크립트 3개, `.env`·`src/shared/` 규격, 빌드·테스트·배포 절차 (Anchor 1.1.2 컴파일·LiteSVM 실행으로 실측 보정)
  - API: [`proc/spec/api/`](../spec/api/README.md) — 주문(`orders`), Solana Pay transaction request·웹 QR 폴백(`solana_pay`), 조회(`reads`), SQLite DDL(`sqlite_schema`)
  - 도면: [diagrams.md](../spec/architecture/diagrams.md) — mermaid 8개 (ADR-012 기준 단일 최신 도면)
  - 결정: [ADR-013](../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)(온체인)·[ADR-014](../spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md)(API), 새 질문 Q-28~Q-32
  - 인수인계: [2026-12-07_claude_design.md](handoffs/2026-12-07_claude_design.md) (시연 1~6·별도 검증 ↔ 계정·명령·API 대응표)
  - 병합 뒤 지휘자가 고친 것: 3a·3b 지시서(등록 경로, 명령 5개, 테스트 순서, `.keys/` 복사 요청, 끝난 증거), `AGENTS.md` #11 `.env.example` 예외, 1단계 구현 초안 맨 위 "설계 문서로 대체됨" 표시
- **1단계 구현 초안 및 ADR-012 명세 전체 동기화** (브랜치 `antigravity/draft`, 커밋 `85d9364`·`7ec5b9a`):
  - 구현 초안: [2026-12-07_구현초안.md](../plan/2026-12-07_구현초안.md) · 인수인계: [2026-12-07_antigravity_draft.md](handoffs/2026-12-07_antigravity_draft.md)
  - 수상작 12선·Solana RFS 프로세스 분석: [20261207_SolanaVenture_수상작_프로세스분석.md](../research/20261207_SolanaVenture_수상작_프로세스분석.md)
  - [ADR-012](../spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) 확정 및 전체 명세·소개서 동기화: 재방문 코스 결제에도 동일 보상 허용(`VisitRecord`는 신규/재방문 온체인 통계용, 동백전 비교 반박 반영), 건당 광고비 상한(`3,000`) 삭제(추천 최소 잔액 `3,000` 설정값 유지), 서비스명 「참여형 경제」, 가상 가게 2곳(`광안리 파도 카페`·`광안리 등대 소품샵`), `pay(expect_reward)` 단일 명령·관광객 Rent 부담, 주문 만료 `300초`(+`3초` 테스트 옵션) 확정
- **0단계 개발 환경 및 devnet 키페어 준비 완료** (2026-12-07)
- 명세를 해커톤 PRD 기준으로 맞춤 ([ADR-011](../spec/decisions/ADR-011_PRD기준_데모범위_재정의.md), 커밋 `755a5f3`)
- Orca 협업 구성: `orca.yaml`, `scripts/worktree-setup.sh`, `scripts/board.sh`, `/cross-review`, `/session-handoff`, 이 파일
- Claude Design 다이어그램을 저장소로 옮김: [claude_design/](../spec/architecture/claude_design/README.md) (주의: `1_prd_simple/board_text.md`는 ADR-012 이전 원본 추출본이므로 숫자는 `prd_hackathon.md`·`seed_data.md`를 따른다)

## 개발 도구 (2026-12-07 설치, WSL 사용자 홈에 설치되어 모든 작업대가 같이 쓴다)
| 도구 | 버전 | 위치 |
|---|---|---|
| Rust | 1.100.1 | `~/.cargo` (rustup) |
| Solana CLI (Agave) / SPL-Token | 3.1.10 (Anchor 1.1.2 권장 버전. 4.4.2 stable도 받아 둠) / 5.5.0 | `~/.local/share/solana/install` |
| Anchor CLI / avm | 1.1.2 / 1.2.2 (+ SBF platform-tools) | `~/.cargo/bin`, `~/.avm` |
| Surfpool | 1.9.0 | `~/.local/bin` |
| Node / Yarn / Bun / uv | 24.10.0 / 1.22.22 / 1.4.5 / 0.13.12 | `~/.nvm`, `~/.local/bin` |
- 시스템 패키지: build-essential, pkg-config, libudev-dev, llvm, libclang-dev, protobuf-compiler, libssl-dev
- 확인: `/tmp`에서 `anchor init` → `anchor build` 성공 (프로그램 `.so` 생성, LiteSVM 테스트 실행)
- 주의: `agave-install`이 GitHub 릴리스를 받지 못하는 문제가 있으면 curl로 `solana-release-x86_64-unknown-linux-gnu.tar.bz2`를 받아 `~/.local/share/solana/install/releases/<버전>/`에 풀고 `.ok` 파일을 만든 뒤 `agave-install init <버전>`
- devnet 설정 및 `.keys/`(git 제외) 시연용 지갑 6종 생성 완료:
  - `platform`: `BMBXJWpJEsxQXHHJiKcPSUHjcbwfRZZLK1Gb2oGfJxuz`
  - `merchant_a`: `BFJtt6ZBhZBJYYtD3ULQSViYtuD2EUCCh9PiWXcmLR6P`
  - `merchant_b`: `EEZVsuJh5vQyKH547uGt6C5CFjG1oVJsYz2buKBKW4GU`
  - `tourist_1`: `8vCxGR9uMuXtaKTx4p6JdhuDGTXeMRLAu3FPmeXZ3Jj7`
  - `tourist_2`: `EEPLx4i97U6mVfLj2hYHgPtyJFEVkMDPWeFZ9QUu9YfS`
  - `creator`: `72hzoRc8SSkNJjUEDTnwJ9c9pcgXaSWrfd1mGZjRuPFz`

## 막힌 것 / 준비할 것
- ~~devnet SOL 충전~~ **해결 (2026-12-08)**: 오너가 [공식 Faucet](https://faucet.solana.com)으로 `platform` 지갑 충전, devnet 잔액 **5 SOL** 확인 ([Q-31](../spec/decisions/open_questions.md), 권장 2.5 SOL 이상). 나머지 지갑은 `seed:token`이 보충한다. CLI `solana airdrop`은 공용 RPC 한도에 걸린다
- ~~ADR-013·014 오너 검토~~ **승인 (2026-12-08)**
- **Phantom 촬영 경로 확인**. 휴대폰 기본 카메라로 Solana Pay QR을 열어 가게 B의 2,000원 devnet 결제를 완료했고, 서버의 공동 서명 메시지가 유지됐다. 정상 결제는 기본 카메라 → Phantom 경로, 프로그램 거절 장면은 웹 시뮬레이션 경로를 사용한다. [실기기 점검 결과](handoffs/2026-12-08_claude_web.md)
- **devnet 빌드는 SBPF v3만**: devnet은 v0·v1 `.so`를 거절한다. 기본 Solana 3.1.10 도구로는 v3를 못 만들어 Solana 4.4.2 도구로 빌드·배포한다 (`SBF_ARCH=v3 SBF_BIN_DIR=<solana 4.x>/bin`). 빠뜨리면 로컬에서만 되는 v0가 나온다. 4.x `cargo-build-sbf`가 공용 `~/.rustup`의 `solana` 도구체인 링크를 v1.57로 바꿨다 (다른 작업대에도 영향)
- **devnet RPC**: 공용 `api.devnet.solana.com`은 이 PC를 `429`로 막는다. 오너가 준 Helius devnet 주소를 메인·작업대 `.env`의 `DEVNET_RPC_URL`에 넣었다 (git 제외, 작업대 준비 때 복사됨). 키는 출력·커밋·브라우저 번들에 넣지 않는다. 해커톤 뒤 키 재발급 권장 (세션 기록에 노출됨)
- 3a 못 한 것 → 4a 검수에서 확인 완료 (v3 CU 66,729, 오류 5개 관측), 3a 보강 `d51fa98`에서 시나리오 테스트로 고정 (7종)
- **3a 검증 참고**: `d51fa98`의 `2003` 시험은 Surfpool 치트코드(`surfnet_setAccount`)로 `Config`를 잠깐 지웠다 되살린다 (치트코드는 `cluster === "localnet"`일 때만 동작)
- **후속 (🟡 4a 개선 권장, 마감 뒤)**: ① 금액 변경 거절 시험에서 로컬 서명 오류와 RPC 오류 구분 ② 체인에서 실패한 거래의 롤백(잔액·신규 PDA) 검증 ③ 로컬 시나리오 시작 때 루프백 RPC·localnet 확인 (devnet 촬영 상태 보호 — 가장 먼저)

## 다음 할 일
1. **3c 소개 홈페이지·화면 디자인**을 진행하고 검수한다. [3c 지시서](../plan/orchestration/3c_claude_design.md) (기준: `output/design/concept-b/`). 3f가 병합됐으므로 시연 화면 손대기 전 `git merge main`, `PayBlockDialog`·`pay-block.css`는 새 디자인으로 다듬기만
2. **촬영 준비**. 촬영 작업대에서 새 출연진으로 devnet을 초기화한 뒤 정상 결제와 거절 장면을 리허설한다. [촬영·리셋 인수인계](handoffs/2026-12-08_claude_web.md)
   - devnet 끝 상태: 시연 1~6을 이미 돌려 관광객 1 토큰 0, 가게 A·관광객 방문 기록이 남았다 → 촬영 전 `cd src && bun run demo:reset -- --new-cast --cluster devnet` 필수 (오너 Account 1에는 시험용 SOL 0.2·토큰 15,000을 보냈고 2,000 결제 1건. 12:3x 오너 요청으로 플랫폼 키가 SOL 1.0·토큰 500,000을 더 보냄 → SOL 1.20·토큰 513,000, platform SOL 2.74 남음 — [거래](https://explorer.solana.com/tx/OWNER_TX_HIDDEN?cluster=devnet). 리셋은 Account 1을 건드리지 않는다)
   - **리허설 (2026-12-08 11:15~11:22, 지휘자, 메인 폴더 `localhost:9100`, `DEMO_SKIP_PRECHECK=true`)**: `demo:reset --new-cast --cluster devnet` 첫 devnet 실행 성공 (cast_epoch 1, 커밋 `3929163`, 옛 키는 `.keys/archive/20261208-021512/`). 이어서 시연 1~6을 데모 서명으로 모두 통과: 1 예치 100,000 · 2 30,000 → 1,200/600/1,200 신규 ([거래](https://explorer.solana.com/tx/2MHaCfvetbF7mrPB7k8HmJzUo3CPQnUEhxMycGDccF5fBaKrYYpR6vTR8FNzHK5ypbztDEFW6LxSD9PWGVN79Py3?cluster=devnet)) · 3 변조 "공동 서명 검증 실패", 3초 주문 "프로그램이 거절함 6001" · 4 5,000 → 200/100/200 재방문 2회차 · 5 플랫폼 키 `6006` 거절(누적 1,400 그대로) 뒤 가게 전액 96,500 인출 · 6 금고 0이면 A 추천 제외 → 3,000 예치로 복귀 · 제작자 화면 1,400원 2건. 서버 오류 로그 0
   - **리허설에서 찾은 것**: 시연 3 "같은 QR 재결제"를 관광객 1로 하면 잔액(10,000 < 30,000) 때문에 "결제 토큰이 부족합니다"가 먼저 나온다 → 촬영은 별도 소액 주문(예: 관광객 2·1,000원)을 결제한 뒤 그 주문으로 재결제 거절을 찍는다. 가게 B 금고는 49,800 (오너 Phantom 2,000 결제 영향, seed 50,000과 200 차이)
   - 리허설로 devnet 상태가 다시 쌓였다 → **촬영 직전에 `demo:reset --new-cast --cluster devnet`을 한 번 더** 돌린다. 키가 바뀌므로 각 작업대의 `.keys/` 사본은 낡는다 (촬영은 메인 폴더에서)
   - 촬영 주의 (4b 재검수): 결제 영수증이 뜬 뒤에 녹화 구간을 잡는다. 제작자 화면은 가게 QR 패널에서 영수증을 확인한 다음 연다. 시연 3의 같은 QR 재결제는 서버 거절(`409 ORDER_ALREADY_PAID`)로 보이고, 프로그램 거절 장면은 `DEMO_SKIP_PRECHECK=true`와 별도 소액 주문으로 찍는다
   - **3f 팝업 촬영 주의**: `DEMO_SKIP_PRECHECK=true`의 "결제 시도 (거절 확인용)"도 결제 시도로 기록된다 → 시연 5·6 거절 장면을 찍을 때 가게 화면에 "승인을 기다리는 중"·60초 팝업이 뜰 수 있으니 닫거나 가게 화면을 함께 찍지 않는다. 터널 없이 localhost로만 시연하면 QR마다 https 팝업 → "PC에서만 시연"으로 끈다. 병합 뒤 휴대폰 Phantom으로 잔액 부족 QR을 한 번 찍어 가게 팝업을 실기기로 확인할 것 (아직 안 함)
   - **결제할 수 있는 지갑**: 저희 결제 토큰(`6bLE…WFjZp`, 플랫폼 키만 발행, 전송 제한 없음)이 있는 devnet 지갑이면 누구나. SOL만 있으면 `NO_TOKEN_ACCOUNT`로 거절된다. 다른 사람이 찍게 하려면 오너 Phantom "보내기" 또는 플랫폼 키로 토큰을 보낸다. 관광객 1 지금 잔액 5,000 (리셋 전)
   - Phantom: 서버 4xx의 `message`를 보여 주지 않고 고정 문구만 띄운다. 승인 화면에 결제 토큰이 "Unknown"으로 보인다(민트 메타데이터 없음 — 3c 토큰 이름·아이콘 제안 뒤 체인 작업 여부 결정). 터널 도메인에는 "This domain is new" 배너가 뜬다
   - **휴대폰으로 QR을 찍으려면 터널이 먼저다** (2026-12-08 12:2x 재발 확인): 서버를 그냥 켜고 `localhost`로 가게 화면을 열면 QR에 `solana:http://127.0.0.1:9100/...`가 들어가 휴대폰이 접속하지 못하고 Phantom이 아무 반응을 하지 않는다. 순서: ① `CLOUDFLARED=<경로> bash src/web/scripts/tunnel.sh` → `https://*.trycloudflare.com` 주소 확인 ② `PUBLIC_BASE_URL=<그 주소> DEMO_SKIP_PRECHECK=true bash src/web/scripts/run.sh dev`(또는 `start`) ③ 가게 화면은 `localhost`로 열어 데모 서명을 그대로 쓰고, QR 아래 주소가 `solana:https://…`인지 확인. 터널 주소는 실행마다 바뀌므로 터널을 다시 켜면 웹도 다시 켠다. cloudflared 바이너리는 저장소에 없다 (3b 작업 때 받은 것을 쓰거나 새로 받는다)
- **후속 (🟡 4f, 마감 뒤)**: 결제 시도 기록이 SQLite 잠금에 걸리면 결제 응답이 최대 3초 늦다 (`api/pay/[id]/route.ts:32·35`, `db.ts:172`). `last_attempt`는 공개 API라 실서비스는 가게 인증 뒤에만 (검토 필요)
- **후속 (🟡 4b, 디자인 구현 때 함께)**: ① `/api/rpc` 오류 JSON의 URL 가림(`scrub`)이 이스케이프를 깨뜨림 ② `smoke-demo-sign.mjs` 상대 경로 실행 실패 ③ ~~가게 QR 패널 폴링 순서 보호~~ (3f에서 `usePolling` 요청 번호로 해결) ④ 실패한 이번 제출과 기존 영수증 구분 표시 ⑤ 제작자 건별 목록 즉시 일치

## 설계 선택지 (2단계에서 확정 — [ADR-013](../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md))
- 정산 대기·포인트 재원·금고 토큰 계정: **PDA 토큰 계정** (`["creator_token", creator]`, `["point_reserve"]`, `["vault_token", merchant]`). 플랫폼 몫은 플랫폼 지갑 ATA
- 재촬영 리셋: 프로그램 리셋 명령 없음. 리허설은 Surfpool 재시작, devnet은 `demo:reset --new-cast`로 새 출연진(가게 A·관광객 2·제작자 키페어 교체)
- `order_id`: `u64` = `max(직전+1, 현재 밀리초×1000)`, 시드는 `to_le_bytes()`, API에서는 문자열
