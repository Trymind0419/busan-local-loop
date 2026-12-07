# 현재 상태

> 통합 담당만 고친다 (메인 폴더, 병합 뒤). 작업 브랜치의 에이전트는 이 파일을 고치지 말고 `proc/state/handoffs/`에 새 파일을 만든다 (AGENTS.md "멀티 에이전트 협업" 절).

- 갱신: 2026-12-07 (Antigravity, 오너 승인으로 `antigravity/draft` 병합 뒤)
- 예선 제출: **2026-12-09** (D-2)
- 흐름: [agent_workflow.md](../spec/work-rules/agent_workflow.md) — Antigravity(초안) → Claude(설계) → Claude(개발) → Codex(검수)
- 넘기는 방식: 수동(기본) 또는 Orca 오케스트레이션(선택, §4). 단계별 지시서: [`proc/plan/orchestration/`](../plan/orchestration/)

## 지금 단계
**0단계·1단계 완료** → 다음은 **2단계 Claude 상세 설계 (`claude/design`)**

## 완료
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
- **devnet SOL 충전**: CLI `solana airdrop`이 공용 RPC 한도에 걸리므로, devnet 배포 전 [공식 Faucet](https://faucet.solana.com)(GitHub 로그인 권장)에서 `platform`, `merchant_a`, `tourist_1`에 devnet SOL 확보 필요 (로컬 Surfpool 개발·테스트는 즉시 가능)
- 코드 없음 (`src/` 비어 있음 — 3단계에서 작성)

## 다음 할 일
1. **2단계 (설계)**: Claude가 `claude/design` 작업대에서 [2026-12-07_구현초안.md](../plan/2026-12-07_구현초안.md) §5 설계 질문 4개에 답하며 `onchain_program.md`, `proc/spec/api/`, `diagrams.md` 작성 ([2_claude_design.md](../plan/orchestration/2_claude_design.md))
2. **3a단계 (프로그램)**: Claude가 `claude/program` 작업대에서 Anchor `ad_vault` 구현·Surfpool 테스트·devnet 배포
3. **4a + 3b단계 (병렬)**: Codex 프로그램 `/cross-review` + Claude `claude/web` Next.js 화면 개발

## 남은 설계 선택지 (2단계에서 확정)
- `CreatorEscrow`·`PointReserve` 토큰 계정 형태 (ATA vs PDA TokenAccount)
- 데모 재촬영(리셋) 시 `VisitRecord` 초기 상태 복구 전략 (`3_reset_demo.ts` 지갑 스왑 권장)
- `order_id` 채번 형식 (`u64` 단조 증가)
