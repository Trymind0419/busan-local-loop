# 단계별 로드맵

해커톤 일정: 예선 제출 **2026-12-09**, 데모데이 **2026-12-15** `[확정]`. 데모 범위와 완료 기준은 [PRD](../prd_hackathon.md) 및 [ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md)(2026-12-07)를 따른다. 멀티 에이전트 실행 순서는 [agent_workflow.md](agent_workflow.md)를 따른다.

## Phase 0 — 결정 확정 및 개발 환경
- [x] 기술 스택과 프로젝트 유형: Next.js 웹앱 + Anchor 1.x ([ADR-008](../decisions/ADR-008_기술스택_웹앱_Anchor.md))
- [x] 배분 실행 위치 결정: **온체인 프로그램 단일 거래** ([ADR-007](../decisions/ADR-007_광고비차감배분_온체인실행.md))
- [x] 데모 범위 PRD 동기화 ([ADR-011](../decisions/ADR-011_PRD기준_데모범위_재정의.md))
- [x] 세부 규칙 확정: 재방문 코스 결제 동일 보상 허용(`VisitRecord`는 신규/재방문 통계용), 건당 광고비 상한 삭제(추천 최소 잔액 `3,000` 설정), 서비스명 「참여형 경제」, 가상 가게 2곳(`광안리 파도 카페`·`광안리 등대 소품샵`), `pay` 단일 명령(`expect_reward`) 및 관광객 Rent 부담, 만료 `300초`/`3초` ([ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md), 2026-12-07)
- [x] 서비스명 「로컬 루프」로 변경 ([ADR-017](../decisions/ADR-017_서비스명_로컬루프.md), 2026-12-08). 앱 화면·워드마크는 3c 브랜치 후속 작업
- [x] WSL2 개발 도구 설치 (Rust 1.100.1, Solana CLI 3.1.10, SPL-Token 5.5.0, AVM 1.2.2, Anchor 1.1.2, Surfpool 1.9.0) 및 `.keys/` 시연 지갑 6종 생성 (2026-12-07)
- [ ] 공식 Faucet으로 시연 지갑(`platform`, `merchant_a`, `tourist_1`) devnet SOL 충전 및 휴대폰 Phantom QR 초기 시험

## Phase 1 — 구현 초안 및 상세 설계 (`antigravity/draft` → `claude/design`)
- [x] 1단계 구현 초안 (`proc/plan/2026-12-07_구현초안.md`) 작성
- [x] 2단계 상세 설계 (`onchain_program.md`, `proc/spec/api/`, `diagrams.md`) 작성 (`claude/design`, ADR-013·014)

## Phase 2 — 토큰과 온체인 프로그램 (`claude/program` + `codex/review-program`)
- [ ] devnet/로컬용 원화 1:1 결제 토큰 발행 스크립트 (Token-2022, 소수점 0)
- [ ] `ad_vault` 프로그램 구현 (명령 5개, ADR-013): `init_config`, `register_creator`, `deposit`, `pay`(`expect_reward` 포함), `withdraw`(가게 본인 서명만)
- [ ] Surfpool 통합 테스트: 시연 1~5 숫자(`100,000 → 97,000 → 96,500 → 0`, `1,400 / 700 / 1,400`), `12,345` 내림, 고액 상한 없음, 재결제·만료·불일치 거절, 예산 부족 실패·무보상 재승인, 플랫폼 인출 거절
- [ ] devnet 배포 및 Codex 독립 교차 검수 (`/cross-review`)

## Phase 3 — 데모 웹 화면 (`claude/web` + `codex/review-web`)
- [ ] 가게 화면(`/merchant`): 보증금 예치·인출(플랫폼 키 거절 시연 포함), 금액 입력·1회용 QR(Solana Pay + 웹 URL QR), 스플릿 영수증 및 성과 리포트(신규/재방문 온체인 통계)
- [ ] 관광객 화면(`/tourist`, `/tourist/pay/[id]`): 코스 선택, 추천 노출(`≥ 3,000` 필터), 보상 확인·지갑 승인, 예산 부족 시 무보상 재승인, 적립 포인트 조회
- [ ] 제작자 화면(`/creator`): 코스 결제 건수 및 누적 예정 수익 조회
- [ ] 휴대폰 실기기 연동 확인 및 Codex 독립 교차 검수

## Phase 4 — 시연 리허설 및 예선 제출 (2026-12-09)
- [ ] devnet 시연 1~6 완주, 탐색기 거래 링크 수집, 데모 영상 촬영
- [ ] 소개서 링크 기입·내부 부록 정리 및 `/hackathon-check` 최종 통과 후 제출
