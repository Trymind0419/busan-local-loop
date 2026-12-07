현황판 미등록(권한): 담당 경로 `proc/state/handoffs/2026-12-08_codex_review-claude-program.md`

# 3a 광고비 금고 프로그램 교차 검수

- 2026-12-08 · Codex · `Trymind0419/codex-review-program`
- 4단계 검수 대상은 `Trymind0419/claude-program`의 `464aef9`.
- 검수 범위는 `git diff 2da223f..Trymind0419/claude-program`. 대상 변경은 `68654e1`로 `main`에 병합됐다. 비교 기준은 PRD, 정산 규칙 §3·§4, 시연 데이터 §4~§6, 온체인 설계, ADR-012·013이다.

## 🔴 치명적 결함 (꼭 고칠 것)

0건.

## 🟡 개선 권장

- **금액 변경 거절 시험의 판정 위치를 분명히 한다.** 현재 거래 도우미는 RPC 호출 전에 로컬 직렬화와 서명 검증을 수행하며, 그 과정에서 발생한 예외도 시연 3-2가 기대하는 문구에 걸린다. 현재 결과는 서명 검증 실패를 확인한다. RPC 단계까지 자동 검증하려면 로컬 오류와 RPC 오류를 구분해 단언하고, 가게·수취 계정 불일치의 거절 이유도 추가로 확인한다. [시나리오:129](../../../src/tests/scenario/scenario.test.ts#L129), [도우미:125](../../../src/tests/scenario/helpers.ts#L125)
- **제출된 거래의 롤백도 검증한다.** 표준 시나리오의 예산 부족은 토큰 이동 전에 `6002`로 거절되며, 잔액·주문·방문 기록이 함께 유지됐다. 테스트 도우미는 체인에 접수됐을 때 `confirmTransaction`의 `value.err`를 읽도록 보강하고, 지급 단계의 실패 후 토큰 잔액과 신규 PDA가 모두 되돌아오는지 별도 로컬 케이스로 검증하면 된다. [도우미:125](../../../src/tests/scenario/helpers.ts#L125), [예산 검사:96](../../../src/anchor/programs/ad_vault/src/instructions/pay.rs#L96), [시나리오:230](../../../src/tests/scenario/scenario.test.ts#L230)
- **로컬 전용 시나리오에 RPC 확인을 추가한다.** 시나리오는 `loadEnv()`의 클러스터와 RPC를 그대로 써서 상태를 변경한다. 로컬 시나리오 시작점에서 루프백 RPC와 클러스터를 확인하면 환경변수를 잘못 물려받아 devnet 촬영 상태를 바꾸는 실수를 막을 수 있다. 이번 검수에서는 루프백 주소를 고정하고 별도의 테스트 지갑을 사용했다. [시나리오 초기화:24](../../../src/tests/scenario/helpers.ts#L24), [환경 설정:55](../../../src/shared/env.ts#L55)

## 🟢 최종 판정 — PASS (통과)

| 기준 | 확인 결과 |
|---|---|
| 명세 일치 | 첫 방문 30,000 → 3,000 → 1,200 / 600 / 1,200. 재방문 5,000 → 500 → 200 / 100 / 200. 광고비율 10%, 건당 상한 없음, 내림 잔여분 플랫폼 귀속. 코스 밖과 무보상 재승인에서 광고비 0, 가게 전액 수령, 방문 횟수 +1을 확인했다. |
| 온체인 보안 | `pay`는 관광객과 `Config.authority`의 공동 서명 및 계정 주소·시드·수취인·민트를 검증한다. 공동 서명이 주문 인자와 계정 목록을 고정한다. `deposit`은 가게 서명과 가게별 시드 및 기존 금고 소유자를 확인한다. `withdraw`는 저장된 시드와 `has_one`으로 가게 키를 묶고, 플랫폼 요청에 `6006`을 반환했다. 주문 재사용과 만료를 거절했고, 정산과 누적값은 체크드 산술을 사용한다. 다섯 명령의 토큰 프로그램은 Token-2022 주소로 고정된다. |
| 한 거래 원자성 | 관광객 결제, 광고비 차감·배분, 방문·포인트·주문 기록을 `pay` 한 명령에 둔다. CPI나 상태 갱신 오류는 상위 명령으로 전파된다. 예산 부족에서는 잔액·방문·주문 기록 유지와 같은 주문의 무보상 재승인을 확인했다. |
| 실행·테스트 | 새 Surfpool에서 금고 100,000 → 97,000 → 96,500 → 0 → 3,000을 확인했다. 추천 화면의 숨김·복귀, 지갑 승인, 거래 조회 뒤 성공 표시와 영수증은 3b 통합 검수 항목이다. |

서버가 주문 DB와 비교해 공동 서명하는 경계, 초기 `Config` 선점 가능성, 데모 키의 겸용은 설계 §7에 기록돼 있다. 주문의 금액·가게·수취 계정·코스 일치와 무보상 재승인 조건을 발급 서버에서 확인한다. [온체인 설계 §7](../../spec/architecture/onchain_program.md#7-보안-검토-메모-codex-검수용)

## 확인 방법과 결과

- Solana 4.4.2의 `cargo-build-sbf`로 `SBF_ARCH=v3 SBF_BIN_DIR=<4.4.2 bin> bun run program:build`를 실행했다. `readelf`에서 ELF 플래그 `0x3`을 확인했다. 재생성한 IDL JSON·TS는 커밋본과 동일했고, `Stack offset` 경고는 없었다.
- Surfpool 1.9.0을 작업대 전용 포트 `8929`에서 새로 실행했다. `program:deploy -- --cluster localnet` → `seed:token -- --cluster localnet` → `seed:onchain -- --cluster localnet` → `NODE_OPTIONS=--test-isolation=none bun run test:scenario` 순으로 실행해 **20/20** 통과했다. SBPF v3 첫 결제는 **66,729 CU**를 썼다.
- `bun run test:unit`의 Rust **7/7**과 `NODE_OPTIONS=--test-isolation=none bash scripts/ts.sh --test tests/unit/*.test.ts`의 TS **26/26**이 통과했다. `bun run typecheck`, `git diff --check`도 통과했다.
- 로컬 결제 두 건을 추가 확인했다. 코스 결제 1은 광고비가 0으로 내림돼 보상 관련 잔액과 카운터가 그대로였고 방문 횟수는 1 늘었다. 영수증의 `rewarded=true`는 광고비 계산을 적용한 거래를 뜻한다. 결제 12,345는 가게에 전액 입금됐고 금고에서 1,234가 차감되어 **493 / 246 / 495**로 들어갔다.
- 로컬 시뮬레이션에서 이전 인수인계의 미확인 오류 5개를 관측했다. **3010** `AccountNotSigner`(가게 서명), **3012** `AccountNotInitialized`(예치 전 가게 금고), **4100** `DeclaredProgramIdMismatch`(프로그램 주소 불일치), **2006** `ConstraintSeeds`(금고 토큰 PDA), **2003** `ConstraintRaw`(민트 소수 자릿수).
- devnet 거래 전송 0건. devnet 시계 오차, Phantom과 웹 화면은 이번 범위 밖이다. 검수 보고서만 커밋한다.

## 오너 요약

- 가게 첫 방문·재방문 결제와 광고비 분배가 시연 숫자대로 맞았다.
- 플랫폼 인출과 같은 주문 재결제가 거절됐고, 예산 부족 시 결제액과 기록이 유지됐다.
- 판정은 **PASS**다. 3b에서 QR 승인부터 영수증 표시까지 이어서 확인한다.

작성자는 거절 시험에서 로컬 서명 오류와 RPC 오류를 구분하고, 체인에서 실패한 거래의 롤백과 로컬 전용 RPC 확인을 보강한다.
