3a단계: 광고비 금고 프로그램 개발 (Claude)

## 목표
설계 도면대로 Anchor 프로그램과 테스트를 만들고 devnet에 배포한다. 웹 화면은 3b단계에서 한다.

## 먼저 읽을 것
1. `CLAUDE.md`, `proc/state/CURRENT_STATE.md`, `proc/spec/work-rules/agent_workflow.md` §2.3
2. `proc/spec/architecture/onchain_program.md` (전체. 특히 §0.2 소스 배치, §3 계정 구조체, §8 스크립트, §10 설정 규격, §11 환경·테스트·배포), `proc/spec/architecture/diagrams.md`, 2단계 인수인계 파일 `proc/state/handoffs/2026-12-07_claude_design.md` ("함정·결정" 절 필독)
3. `proc/spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md`
4. `proc/spec/FSD/seed_data.md` §4·§5·§6 (기대 숫자 — ADR-012 반영: 재방문 코스 결제 5,000에도 광고비 500 배분, 금고 96,500, 건당 상한 없음)

## 만들 것 (이 순서로, 하나가 돌면 커밋)
1. `anchor init`과 환경 고정 (onchain_program §11.1, `anchor-lang = "=1.1.2"`). 만든 직후 프로그램 키페어를 `.keys/ad_vault-keypair.json`에 보관 (§11.3)
2. 명령 **5개**: `init_config` → `register_creator` → `deposit` → `pay`(가게 입금·금고 차감·40/20/40 배분·방문 기록·주문 완료를 한 명령으로, `expect_reward` 포함) → `withdraw`(가게 서명만, 플랫폼 키 거절). 계정 구조체는 §3의 블록을 그대로 옮긴다
3. 같은 주문 ID 재결제 거절, 주문 만료 거절, 금액·가게 불일치는 공동 서명 검증으로 거절 (§5.2)
4. 예산 부족 시 보상 거래 실패(`6002`), 보상 없는 결제
5. `src/shared/` 공용 코드 (§10.2: IDL, 상수, PDA, 금액 계산, 거래 조립, 배치 파일)
6. 시드·리셋 스크립트 3개 (§8: `seed:token`, `seed:onchain`, `demo:reset`)
7. 테스트: **`anchor test`가 아니라** onchain_program §11.2의 필수 3줄 — `cargo test --lib`(계산·크기), `bun run test:unit`(공용 코드), 시나리오(`localnet:up` → `program:build` → `program:deploy` → `seed:token` → `seed:onchain` → `test:scenario`, 시연 1~6 → 별도 검증 ①~③ 순서와 §9·§9.1 숫자 그대로). 12,345 → 1,234 → 493/246/495, 50,000 → 5,000(상한 없음) 계산 포함
8. devnet 배포 (§11.3). `program:deploy` 직후 다른 작업 없이 바로 `seed:token` → `seed:onchain` (`init_config` 선점 방지, §7). 프로그램 주소와 토큰 주소를 배치 파일과 인수인계에 기록

## 지킬 것
- 담당 경로 등록: `AGENT_NAME=claude bash scripts/board.sh claim "금고 프로그램" src/anchor src/shared src/scripts src/tests src/package.json src/bun.lock src/tsconfig.json .gitignore .env.example`
- 고칠 수 있는 곳: 위 등록 경로(`src/` 아래 프로그램·공용 코드·스크립트·테스트, 저장소 루트의 `.gitignore`·`.env.example`), 인수인계 파일. 설계와 다르게 만들어야 하면 먼저 ADR을 쓴다
- 키 파일(`.keys/`, `*-keypair.json`)과 `.env*`는 커밋하지 않는다. 값이 예시뿐인 `.env.example`만 예외다 ([ai_rules](../../spec/work-rules/ai_rules.md))
- `anchor build`가 성공해도 출력에 `Stack offset`·`Program ID mismatch`가 없는지 본다. `anchor keys sync`는 실행하지 않는다. `/tmp`에서 빌드하지 않는다 (인수인계 "함정·결정")
- devnet 시연(시연 1·2 등)은 돌리지 않는다. 돌리면 촬영 전에 `demo:reset --new-cast`가 필요해진다 (§11.2). 시연 2 거래 링크는 3b가 화면으로 얻는다
- devnet `platform` 지갑 SOL이 2.5 미만이면 배포 전에 `ask`로 지휘자에게 알린다 ([Q-31](../../spec/decisions/open_questions.md))
- WSL에 Rust·Solana CLI·Anchor·Surfpool이 없으면 설치하지 말고 바로 `ask`로 지휘자에게 알린다 (0단계 미완료)

## 끝낼 때
1. 테스트 결과(명령과 통과 개수)와 onchain_program §11.4 "확인하지 못한 것"의 확인 결과를 인수인계 파일 `proc/state/handoffs/YYYY-MM-DD_claude_program.md`에 적는다
2. `bash scripts/board.sh release`
3. 보고 본문에 브랜치 이름, 테스트 결과, devnet 프로그램 주소·토큰 주소, 못 한 것
4. 보고 본문에 **`.keys/` 복사 요청**을 넣는다: "작업대 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`(devnet에서 `demo:reset --new-cast`를 돌렸다면 바뀐 `merchant_a`·`tourist_1`·`tourist_2`·`creator.json`과 `archive/`도)을 메인 폴더 `.keys/`에 덮어써 복사해 달라" (§11.3. 작업 에이전트는 메인 폴더를 고치지 않는다)

## 끝난 증거
onchain_program §11.2의 필수 테스트 3줄이 실제로 돌아 통과하고, devnet 배포와 `seed:token`·`seed:onchain` 거래 서명(Explorer 링크)이 있다. (devnet 시연 2 거래 링크는 3b의 끝난 증거로 넘겼다 — 2단계 인수인계 '못 한 것'의 (가)안)
