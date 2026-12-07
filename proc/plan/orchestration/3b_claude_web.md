3b단계: 데모 웹 화면 개발 (Claude)

## 목표
devnet에 배포된 금고 프로그램을 쓰는 Next.js 웹을 만들어, 시연 1~6을 화면에서 끝까지 보여 준다.

## 먼저 읽을 것
1. `CLAUDE.md`, `proc/state/CURRENT_STATE.md`, 3a단계 인수인계 파일 `proc/state/handoffs/2026-12-08_claude_program.md` (devnet 주소, 스크립트, 함정), 2단계 인수인계 파일 `proc/state/handoffs/2026-12-07_claude_design.md` ("함정·결정" 절)
2. `proc/spec/api/` (README, `orders.md`, `solana_pay.md`, `reads.md`, `sqlite_schema.md`), `proc/spec/architecture/diagrams.md`, `proc/spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md`
3. `proc/spec/architecture/onchain_program.md` §8(시드·리셋 스크립트), §10(`.env`·`src/shared/` 규격), §11(환경·배포 — Surfpool로 리허설할 때)
4. `proc/spec/FSD/features.md` §1 Must·§4, `proc/spec/user-flow/scenarios.md` §3
5. 화면에 보일 문구·숫자: `proc/spec/FSD/seed_data.md` §4·§5 (ADR-012 반영 숫자가 최상위 기준이며, `1_prd_simple/board_text.md`는 레이아웃·흐름 참고용)

## 만들 것 (이 순서로)
0. API를 만들기 전에 [solana_pay §8](../../spec/api/solana_pay.md)의 Phantom 실기기 점검 7개부터 하고, 결과로 촬영 경로(Solana Pay QR / 웹 결제 QR / 서명 보조)를 정한다 ([Q-30](../../spec/decisions/open_questions.md)). 실기기 확인이 필요하면 `ask`로 오너에게 요청한다
1. 가게: 주문 화면(금액 입력 → 300초/3초 주문 QR), 금고 예치·인출(플랫폼 키 거절 테스트 포함), 스플릿 정산 영수증 및 성과 내역(신규/재방문 온체인 통계)
2. 관광객: 결제 화면(가게·금액·예상 보상, "보상 없음" 재승인 안내), 거래 결과 조회 뒤 성공 및 스플릿 영수증 표시
3. Solana Pay transaction request API (및 웹 URL QR 폴백), 코스 확인·공동 서명
4. 코스 목록·추천(금고 잔액 추천 최소 기준 3,000 필터), 제작자 예정 수익
- 시드: 온체인 시드는 3a의 스크립트(`seed:token`·`seed:onchain`)를 쓰고, DB 시드(`광안리 로컬 오션뷰 코스`, `광안리 파도 카페`, `광안리 등대 소품샵`)는 웹 서버 시작 때 넣는다 ([sqlite_schema §3](../../spec/api/sqlite_schema.md)). 별도 시드 등록 스크립트는 만들지 않는다
- Phantom이 Solana Pay QR을 못 열면: 일반 QR → 고객 웹 화면 → 연결한 지갑에서 승인 (PRD §5)

## 지킬 것
- devnet 주소·IDL은 `src/shared/deployments/devnet.json`, `src/shared/idl/`, 거래 조립은 `src/shared/tx.ts`를 그대로 쓴다 (3a 산출물, 고치지 않는다)
- devnet RPC는 `.env`의 `DEVNET_RPC_URL`(Helius 키 포함, 작업대 준비 때 복사됨)을 **서버에서만** 쓴다. `NEXT_PUBLIC_*`로 내보내거나 브라우저 번들·로그·커밋·인수인계에 키를 넣지 않는다. 브라우저가 체인을 읽어야 하면 서버 API를 거치거나 공용 devnet RPC를 쓴다. 공용 `api.devnet.solana.com`은 이 PC에서 `429`가 잦다
- devnet에서 시연을 돌리면 상태(금고 잔액·방문 기록)가 쌓인다. 확인한 시연과 끝 상태를 인수인계에 적고, 촬영 전 `demo:reset --new-cast`가 필요한지 밝힌다
- 로컬 Surfpool로 리허설할 때 프로그램은 3a 인수인계의 SBPF·빌드 방법을 따른다 (`SBF_ARCH`·`SBF_BIN_DIR`)
- 권한 창을 줄이려면 명령에 `$(...)`·`<(...)`·heredoc·`export PATH=`·`cd <경로> && git`을 쓰지 않고, 파일은 Write/Edit 도구로 쓴다
- 담당 경로 등록 (3a가 현황판에서 해제한 뒤): `AGENT_NAME=claude bash scripts/board.sh claim "데모 웹" src/web src/package.json src/bun.lock` (`src/package.json`은 `workspaces`에 `web` 한 줄을 더하는 데만 고친다). 프로그램·`src/shared/`·스크립트 코드는 고치지 않는다. 수정이 필요하면 `ask`로 지휘자에게 알린다
- 웹 포트는 `source .ports.env.local` 뒤 `APP_PORT`를 쓴다
- 비밀·키 파일과 `.env*`는 커밋하지 않는다. 값이 예시뿐인 `.env.example`만 예외다 ([ai_rules](../../spec/work-rules/ai_rules.md))

## 끝낼 때
1. `proc/state/handoffs/YYYY-MM-DD_claude_web.md`에 실행 방법, Phantom 실기기 점검 결과, 시연 1~6을 화면에서 확인한 결과, devnet 끝 상태를 적는다 (못 본 것은 "확인 못함")
2. `bash scripts/board.sh release`
3. 보고 본문에 브랜치 이름, 실행 명령, 시연별 확인 결과, 시연 2 devnet 거래 링크

## 끝난 증거
로컬에서 웹을 켜고 devnet으로 시연 2(30,000원 결제)가 화면과 거래 링크로 확인된다. (3a에서 넘겨받은 증거)
