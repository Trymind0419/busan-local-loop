# 1단계 구현 초안 및 ADR-012 명세 동기화 인수인계

- 날짜·에이전트·브랜치: `2026-12-07` · `Antigravity` · `antigravity/draft` (작업대: `.worktrees/antigravity-draft`)
- 단계: `1단계 (구현 초안)` + 오너 직접 지시에 따른 `ADR-012 명세 전체 동기화 및 수상작 프로세스 리서치`

## 한 것 (바뀐 파일 경로)

1. **수상작 프로세스·흐름 분석 리서치 작성**:
   - `proc/research/20261207_SolanaVenture_수상작_프로세스분석.md`: `input/Solana Venture 트랙 아이디어 방향 안내.docx`의 6대 방향 수상작 12선(`Zoneless`, `DashX`, `Nomu`, `Flovia`, `MCPay`, `CrowdBrain`, `attn.markets` 등)과 Solana RFS(2026.11) 프로세스를 분석하고, Web2 추상화 체크아웃·스플릿 정산 영수증·비수탁 마케팅 금고·반복 방문 보상 루프를 도출.
2. **오너 확정 결정 ADR 작성 및 명세 일괄 동기화 (`ADR-012`)**:
   - `proc/spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md` (신규)
   - `proc/spec/decisions/ADR-011_PRD기준_데모범위_재정의.md`, `proc/spec/decisions/open_questions.md`
   - `proc/spec/README.md`, `proc/spec/prd_hackathon.md`, `proc/spec/hackathon_guideline.md`
   - `proc/spec/rules/settlement_rules.md`, `proc/spec/FSD/seed_data.md`, `proc/spec/FSD/features.md`
   - `proc/spec/user-flow/scenarios.md`, `proc/spec/business_model.md`, `proc/spec/product.md`, `proc/spec/pitch_qna.md`
   - `proc/spec/architecture/data_model.md`, `proc/spec/work-rules/ai_rules.md`, `proc/spec/work-rules/roadmap.md`
   - `proc/plan/orchestration/2_claude_design.md`, `3a_claude_program.md`, `3b_claude_web.md` 및 `.agents/skills/cross-review/SKILL.md`, `.claude/skills/cross-review/SKILL.md` (다음 단계 설계·개발·검수 에이전트가 모두 ADR-012 숫자를 기준으로 삼도록 동기화)
   - *(로컬 산출물, Git 제외)* 메인 폴더 `output/소개서/참여형경제_소개서.md` 동기화 완료
3. **1단계 구현 초안 작성**:
   - `proc/plan/2026-12-07_구현초안.md`: `src/` 폴더 구조(`anchor`, `shared`, `scripts`, `web`), 모듈 의존 순서, 시연 우선순위(1·2·4·5 → 3 → 6·별도검증), 기술 위험 6가지와 대안, 2단계 설계 질문 4개 작성.

## 못 한 것

- 코드 작성 (`src/`는 1단계 규칙에 따라 건드리지 않음 — 3단계에서 진행).
- devnet 지갑(`.keys/` 6종 생성 완료)의 **공식 Faucet SOL 충전**: CLI `solana airdrop`이 공용 RPC 한도에 걸리므로 오너가 웹 Faucet(`https://faucet.solana.com`)에서 `platform`, `merchant_a`, `tourist_1` 세 주소에 충전 필요 (로컬 Surfpool 개발·테스트는 즉시 가능).

## 다음 에이전트가 할 일 (2단계: Claude `claude/design`)

1. 오너 허락 후 이 브랜치(`antigravity/draft`)가 `main`에 병합되면, 최신 `main`에서 `claude/design` 작업대를 만든다.
2. `proc/plan/2026-12-07_구현초안.md`와 `proc/spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md`, `proc/spec/FSD/seed_data.md`를 먼저 읽고 **초안 §5의 설계 질문 4개**에 답하며 다음 설계 도면 3종을 작성한다:
   - `proc/spec/architecture/onchain_program.md`: PDA 6종 시드·필드·바이트 크기, 명령 4개(`init_config`, `deposit`, `pay(expect_reward)`, `withdraw`) 인자·서명자·검증 순서·Token-2022 CPI, 커스텀 오류 코드, 정수 내림 수식(`12,345 → 1,234 → 493/246/495`, 건당 상한 없음)
   - `proc/spec/api/`: 주문 생성·조회 REST API, Solana Pay Transaction Request(`GET`/`POST`) 및 `platform_signer` 부분 서명 계약, 웹 QR 폴백 흐름
   - `proc/spec/architecture/diagrams.md`: 시스템 구성도, 결제·배분 단일 거래 시퀀스, 주문 및 추천 노출 상태 전이도 (Mermaid)
3. 시연 1~6(특히 시연 4 재방문 `5,000 → 광고비 500, 금고 96,500`, 시연 5 회수 `96,500`)이 설계 도면의 계정·명령만으로 100% 설명되는지 인수인계 파일에 한 줄씩 대응시켜 검증한다.

## 함정·결정 (관련 ADR, 주의 사항)

- **최상위 규칙 변경 ([ADR-012](../../spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md))**:
  1. **재방문 코스 결제도 동일 보상**: 코스에 포함된 가게 결제(`on_course == true`, 금고 잔액 충분)는 첫 방문·재방문 구분 없이 결제액의 10%를 차감해 `40/20/40`으로 나눈다. 광고비 `0원`은 **코스 밖 결제**와 **예산 부족 시 무보상 재승인(`expect_reward = false`)** 두 경우뿐이다.
  2. **`VisitRecord` PDA 유지**: 삭제하지 말고 모든 성공 결제마다 `paid_count += 1`을 기록해 가게 리포트의 **신규 유입(`1`) vs 재방문(`2+`) 온체인 통계**로 쓴다.
  3. **건당 광고비 상한 삭제**: `min(..., 3000)`을 쓰지 않는다 (`50,000`원 결제 시 광고비 `5,000`원). 단, 추천 노출 최소 금고 잔액 설정값은 `3,000`으로 유지한다.
  4. **구버전 보드 주의**: `proc/spec/architecture/claude_design/1_prd_simple/board_text.md`는 원본 캔버스 추출본이라 ADR-012 이전 숫자(`3,000` 상한, 재방문 `0원`, 회수 `97,000`)가 남아 있으므로 숫자 기준으로 삼지 말 것.
- **Anchor 1.1.2 환경 주의**: WSL에 설치된 버전은 `anchor-cli 1.1.2` + `solana-cli 3.1.10` + `surfpool 1.9.0`이다. Token-2022는 반드시 `anchor_spl::token_interface`와 `transfer_checked`로 다루고, 워크스페이스 초기화 시 `anchor init`의 Anchor 1.1.2 기본 패키지 구성을 따른다.

## 확인 방법 (실행할 명령, 기대 결과)

```bash
# 1) 브랜치 커밋 및 산출물 확인
git log main..antigravity/draft --stat

# 2) 초안 필수 5개 섹션 및 ADR-012 문서 존재 확인
ls -la proc/plan/2026-12-07_구현초안.md \
       proc/state/handoffs/2026-12-07_antigravity_draft.md \
       proc/spec/decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md \
       proc/research/20261207_SolanaVenture_수상작_프로세스분석.md
```
