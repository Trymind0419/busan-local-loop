3b단계: 데모 웹 화면 개발 (Claude)

## 목표
devnet에 배포된 금고 프로그램을 쓰는 Next.js 웹을 만들어, 시연 1~6을 화면에서 끝까지 보여 준다.

## 먼저 읽을 것
1. `CLAUDE.md`, `proc/state/CURRENT_STATE.md`, 3a단계 인수인계 파일 (프로그램 주소, 토큰 주소)
2. `proc/spec/api/`, `proc/spec/architecture/diagrams.md`
3. `proc/spec/FSD/features.md` §1 Must·§4, `proc/spec/user-flow/scenarios.md` §3
4. 화면에 보일 문구·숫자: `proc/spec/FSD/seed_data.md` §4·§5 (ADR-012 반영 숫자가 최상위 기준이며, `1_prd_simple/board_text.md`는 레이아웃·흐름 참고용)

## 만들 것 (이 순서로)
1. 가게: 주문 화면(금액 입력 → 300초/3초 주문 QR), 금고 예치·인출(플랫폼 키 거절 테스트 포함), 스플릿 정산 영수증 및 성과 내역(신규/재방문 온체인 통계)
2. 관광객: 결제 화면(가게·금액·예상 보상, "보상 없음" 재승인 안내), 거래 결과 조회 뒤 성공 및 스플릿 영수증 표시
3. Solana Pay transaction request API (및 웹 URL QR 폴백), 코스 확인·공동 서명
4. 코스 목록·추천(금고 잔액 추천 최소 기준 3,000 필터), 제작자 예정 수익
5. 시드 데이터(`광안리 로컬 오션뷰 코스`, `광안리 파도 카페`, `광안리 등대 소품샵`) 등록 스크립트
- Phantom이 Solana Pay QR을 못 열면: 일반 QR → 고객 웹 화면 → 연결한 지갑에서 승인 (PRD §5)

## 지킬 것
- 담당 경로 등록: `AGENT_NAME=claude bash scripts/board.sh claim "데모 웹" src/web` (실제 경로는 설계에 맞춘다). 프로그램 코드는 고치지 않는다. 프로그램 수정이 필요하면 `ask`로 지휘자에게 알린다
- 웹 포트는 `source .ports.env.local` 뒤 `APP_PORT`를 쓴다
- 비밀·키 파일은 커밋하지 않는다

## 끝낼 때
1. `proc/state/handoffs/2026-12-07_claude_web.md`에 실행 방법과 시연 1~6을 화면에서 확인한 결과를 적는다 (못 본 것은 "확인 못함")
2. `bash scripts/board.sh release`
3. 보고 본문에 브랜치 이름, 실행 명령, 시연별 확인 결과

## 끝난 증거
로컬에서 웹을 켜고 devnet으로 시연 2(30,000원 결제)가 화면과 거래 링크로 확인된다.
