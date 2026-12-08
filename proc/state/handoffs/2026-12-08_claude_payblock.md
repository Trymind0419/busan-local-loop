# 3f 결제 막힘 팝업 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · Claude (작업 에이전트, Orca task `task_01745dca7a97`) · `Trymind0419/claude-web`
- 단계: 3(개발) — 3f. 지시서 [3f_claude_payblock.md](../../plan/orchestration/3f_claude_payblock.md)
- 커밋: `1cea001`(ADR·명세) → `dfee6fb`(기능·테스트) → `6c915e3`(표시 다듬기). 시작 전 `git merge main`(`601e68a`까지)

## 한 것 (바뀐 파일 경로)

**계약 (코드보다 먼저)** — [ADR-016](../../spec/decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md)
- `POST /api/pay/{id}`가 끝날 때마다 주문별 **마지막 시도 1줄**을 SQLite `order_pay_attempts`에 덮어쓴다 (`seq` +1). 거절 → `rejected` + 코드·메시지·`details`, 발급(200) → `issued` + 지갑에 보낸 `message`·`{on_course, expect_reward}`
- `GET /api/orders/{id}` 응답에 `last_attempt` **추가** (`{seq, kind, code, message, details, at, account}`, 없으면 `null`). 기존 필드·`POST /api/pay` 응답 본문은 그대로
- 명세: `proc/spec/api/orders.md` §3·§3.3(새 절), `solana_pay.md` §3.1(시도 기록)·§7, `sqlite_schema.md` §2.10(DDL)·§3.2(재시드 때 지움)·§4

**서버**
- `src/web/src/lib/server/attempts.ts` (새): `recordAttempt`·`recordAttemptSafe`·`getLastAttempt`·`safeDetails`·`shortAccount`
- `src/web/src/lib/server/db.ts`: `order_pay_attempts` 표 (`CREATE TABLE IF NOT EXISTS`, `SCHEMA_VERSION`은 그대로 → 기존 촬영 DB를 지우지 않고 표만 더한다), 재시드 삭제 목록에 추가
- `src/web/src/lib/server/http.ts`: `ERROR_CODES` 내보내기, `toApiError` export
- `src/web/src/lib/server/orders.ts`: 응답에 `last_attempt`
- `src/web/src/app/api/pay/[id]/route.ts`: `buildPay` 앞뒤로 기록 (결제 거래·서명·검사는 손대지 않음)
- `src/web/src/lib/types.ts`: `LastAttempt`, `OrderResponse.last_attempt`

**화면**
- `src/web/src/lib/payBlock.ts` (새): 코드 → 팝업 문구 (`http.ts` `ErrorCode` 18개 전부 + 화면 전용 `NOT_CONFIRMED`·`QR_NOT_HTTPS`·`TX_*`). 가게/관광객 시점별 문구
- `src/web/src/components/PayBlockDialog.tsx` (새) + `pay-block.css` (새): 네이티브 `<dialog>.showModal()`, `role="dialog"`·`aria-modal`·`aria-labelledby/describedby`, Esc·바깥 클릭·닫기 버튼, 열릴 때 닫기 버튼으로 포커스, 닫히면 원래 자리로. 색은 `globals.css` 변수만 빌려 씀
- `src/web/src/app/merchant/MerchantView.tsx` (QR 패널)
- `src/web/src/app/tourist/pay/[orderId]/PayView.tsx`

**팝업 목록**
| 언제 | 어디 | 무엇 |
|---|---|---|
| `last_attempt.kind = rejected` (seq 증가) | 가게 QR 패널 | 코드별 팝업 + 숫자 + 할 일 + 손님 지갑 줄인 주소. 버튼: 만료 → "새 QR 만들기", 보상 불가 → "웹 결제 QR 보기", 이미 결제 → "영수증 보기" |
| `issued` | 가게 QR 패널 | 팝업 아님. QR 아래 "손님 휴대폰에 결제 내용이 떴어요. 승인을 기다리는 중 · 지갑 PUP6…Ejfc" |
| `issued` 뒤 60초(화면이 처음 본 시각부터) 온체인 기록 없음, 주문 유효 | 가게 QR 패널 | "승인했는지 · Devnet(Testnet Mode)인지 · 수수료 SOL 확인" 팝업 (시도마다 한 번, 결제 확인되면 자동 닫힘) |
| 만든 QR이 `solana:https://`가 아님 | 가게 QR 패널 | "이 QR은 휴대폰에서 열 수 없습니다 … 터널·`PUBLIC_BASE_URL`" 팝업. "PC에서만 시연 (다시 띄우지 않기)"를 누르면 그 화면에서는 다시 안 뜸 (기존 작은 배너는 남김) |
| 서버 거절(HttpError, `REWARD_UNAVAILABLE` 제외)·프로그램 거절(TxFailure, 취소·`6002`·blockhash 제외)·지갑이 거래를 바꿈 | 관광객 웹 결제 | 같은 팝업 부품 (기존 줄 글자 배너도 그대로) |

**테스트**: `src/web/tests/pay-attempts.test.ts` (새, 13개) — 거절·발급·덮어쓰기(seq·마지막만)·주문 없음·비밀 값(API 키·전체 주소 안 남음)·재시드 삭제·기존 DB에 표 추가, 코드→문구 전수 매핑(`ERROR_CODES` = 문구 키), 숫자 표기, https 아님, 관광객 TxFailure 분기

**확인 (작업대 `APP_PORT=9120`, devnet, `DEMO_SKIP_PRECHECK=false`, 터널 없음)** — 스크린샷 `output/design/shots/` (커밋 안 함, git 제외 폴더)
- `payblock-qr-not-https.png` — QR 만들기 직후, 포커스가 닫기 버튼으로 이동 확인
- `payblock-merchant-insufficient-token.png` — Phantom처럼 `POST /api/pay`(관광객 1, 토큰 5,000 < 30,000) → 409 → 가게 팝업 "잔액 5,000원 < 결제 30,000원 (25,000원 부족) · 손님 지갑 47qP…cif5". Esc로 닫은 뒤 폴링 2회 넘게 다시 안 뜸
- `payblock-tourist-insufficient-token.png` — 같은 주문을 관광객 웹 결제(데모 지갑 관광객 1)로 → 관광객 팝업, 그 시도(seq 2)로 가게 팝업도 다시 뜸
- `payblock-merchant-expired.png` — 3초 주문 → 410 → "만료 시각 12:4x:xx" + "새 QR 만들기"
- `payblock-merchant-issued.png` — 2,000원 주문에 관광객 2로 `POST` → 200 → 상태 한 줄
- `payblock-merchant-not-confirmed.png` — 아무도 서명하지 않음 → 59초 뒤 확인 팝업
- devnet에 보낸 거래 0건 (`POST /api/pay`는 조립·부분 서명만, 아무도 서명·전송하지 않음). devnet 리셋 안 함. 메인 9100 서버·터널 건드리지 않음 (9120 서버는 끝나고 껐다)

## 못 한 것
- **Phantom 실기기 확인 안 함** (터널을 켜지 않음 — 지휘자가 쓰는 중). 가게 팝업은 `POST /api/pay`를 직접 불러 Phantom 요청을 흉내 내 확인했다. 휴대폰으로 찍어 409가 났을 때 가게 화면에 팝업이 뜨는지는 촬영 리허설 때 한 번 본다
- 정상 결제(서명·전송)까지 이어지는 흐름은 이번에 다시 돌리지 않았다 (결제 경로 코드는 안 바뀜, 기존 테스트 17개 통과)
- 4b 🟡 후속(폴링 순서 보호 등)은 손대지 않음. 다만 팝업은 `seq`로 옛 응답을 무시한다

## 다음 에이전트가 할 일
1. **Codex**: `/cross-review` — 커밋 `1cea001..6c915e3`. 특히 기록이 결제 응답을 바꾸지 않는지(`recordAttemptSafe`), `safeDetails`가 RPC 주소·전체 지갑 주소를 남기지 않는지, `PayBlockDialog` 접근성(Esc·포커스·`role`), 가게 패널 effect의 `seq` 처리
2. 지휘자: 오너 허락 뒤 `main` 병합. 병합 뒤 촬영 PC에서 터널 + Phantom으로 잔액 부족 QR을 한 번 찍어 가게 팝업 확인
3. 디자인 작업자(3c): `git merge main` 뒤 `PayBlockDialog`·`pay-block.css`를 새 디자인 언어로 다듬는다 (`.pb-*` 클래스, `globals.css` 변수 사용)

## 함정·결정
- [ADR-016](../../spec/decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md). 버린 것: 시도 로그 전부 쌓기(주문당 1줄로 충분), `at`(초)으로만 구분(같은 초 두 번 시도를 놓침 → `seq`), 60초를 서버 시각으로(시계 차이 → 화면이 처음 본 시각)
- **`DEMO_SKIP_PRECHECK=true`의 "결제 시도 (거절 확인용)"도 `POST /api/pay`를 부르므로 `issued`로 기록된다.** 주문이 `pending`이면 가게 화면에 "승인을 기다리는 중"과 60초 뒤 팝업이 뜰 수 있다 → 거절 장면 촬영 때 가게 화면을 같이 찍지 않거나 팝업을 닫는다 (ADR-016 결과)
- 터널 없이 `localhost`로만 시연하면 QR을 만들 때마다 https 팝업이 뜬다 → 첫 팝업에서 "PC에서만 시연 (다시 띄우지 않기)" (새로고침하면 다시 뜬다)
- `last_attempt`는 공개 API에 줄인 지갑 주소·잔액 숫자를 보인다. 데모는 괜찮지만 실서비스는 가게 인증 뒤에만 — **검토 필요**
- `SCHEMA_VERSION`을 올리면 촬영 DB가 지워진다. 그래서 올리지 않고 `CREATE TABLE IF NOT EXISTS`로 표만 더했다 (테스트로 확인)
- 스크린샷 도구: 이 PC의 headless Chromium은 `libnss3`·`libnspr4`·`libasound2`가 없고 한글 글꼴이 없다. 설치하지 않고 `apt-get download` + `dpkg -x`로 scratchpad에 풀어 `LD_LIBRARY_PATH`로, 글꼴은 Windows 맑은 고딕을 `FONTCONFIG_FILE`로 붙였다 (다음에 필요하면 같은 방법)
- 스크린샷 폴더 `output/design`은 3c(claude-brand) 담당 경로지만 git 제외 폴더이고 `payblock-*.png`만 만들었다 (지시서가 정한 위치)

## 확인 방법
```bash
cd src/web && bun run typecheck && bun run test && bun run build
# 기대: tsc 오류 0 · tests 30 pass 0 fail · build 성공
```
브라우저 (작업대 포트로):
```bash
bash src/web/scripts/run.sh start        # APP_PORT=9120 (.ports.env.local)
# 1) localhost:9120/merchant?m=merchant-b 에서 30,000원 QR → https 아님 팝업
# 2) curl -s -X POST localhost:9120/api/pay/<주문번호> -H 'Content-Type: application/json' -d '{"account":"<토큰 모자란 관광객 지갑>"}'
#    → 409 INSUFFICIENT_TOKEN, 1.5초 안에 가게 화면 팝업
# 3) GET localhost:9120/api/orders/<주문번호> → "last_attempt": {"seq":1,"kind":"rejected","code":"INSUFFICIENT_TOKEN",...}
```

---

## 4f 검수 수정 (2026-12-08, Claude, Orca task `task_6562183c8059`)

근거: [Codex 4f 검수 — REJECT 🔴 1건](2026-12-08_codex_review-claude-web-payblock.md) (`Trymind0419/codex-review-claude-web`). 수정 커밋 `ce4841a`.

### 고친 것
- 🔴 **60초 팝업이 최신 시도·결제 완료를 따라가지 않음**
  - `src/web/src/lib/payWatch.ts` (새, React와 무관한 순수 함수): 주문 지켜보기 상태(`OrderWatch`). ① 같은 주문에서 한 번 `paid`+영수증을 보면 그 응답을 고정한다 — 늦게 도착한 `pending`이 영수증을 되돌리지 않는다 ② 시도는 `seq`가 커질 때만 새 시도 ③ 60초 팝업은 (주문, `seq`)에 묶인다: 그 `seq`가 최신 시도이고 `issued`이며 주문이 결제 전·만료 전일 때만 뜨고(`timeoutDue`), 열린 뒤에도 새 시도·결제 완료·만료가 오면 닫힌다(`timeoutValid`). 새 시도는 받은 시각부터 다시 잰다
  - `src/web/src/lib/client/hooks.ts` `usePolling`: 요청 번호로 늦게 도착한 응답을 버린다 (4b 🟡 "가게 QR 패널 폴링 순서 보호"도 함께 해결)
  - `src/web/src/app/merchant/MerchantView.tsx` OrderPanel: 상태·영수증·발급 줄·팝업을 `payWatch`로 정한다. 새 시도가 오면 이전 거절·60초 팝업을 닫는다
- 🟡 `src/web/src/lib/server/attempts.ts`: `details.field`는 허용 목록(`account`·`order_id`)만 남기고, 그 밖의 값(임의 문자열·공개키)은 버린다
- 🟡 `src/web/src/components/PayBlockDialog.tsx`: `fallbackFocus` — 닫을 때 원래 요소가 사라졌거나(`isConnected` 아님)·비활성·`body`면 대체 대상으로. 관광객 화면은 재시도 버튼(`pay-retry-btn`) → 결제 버튼 → 보상 없이 결제 → 가게 이름 제목(`tabIndex=-1`), 가게 화면은 "QR 만들기"
- 명세 동기화: ADR-016 #3(`field` 허용 목록)·#5(paid 고정, (주문, `seq`) 묶음), `orders.md` §3.3, `sqlite_schema.md` §2.10

### 확인 방법
- `cd src/web && bun run typecheck && bun run test && bun run build` → tsc 오류 0, **37/37 통과**(새 7: `tests/pay-watch.test.ts` (가) paid 뒤 늦은 pending, (나) seq 3 팝업 뒤 seq 4·옛 seq 무시, (다) 만료가 먼저·만료 시각을 넘김·결제 완료와 60초 동시·59초에 새 거절 / `pay-attempts.test.ts`의 `field` 허용 목록 검사 추가), 빌드 성공
- 브라우저 재현 (작업대 9120, Playwright로 `GET /api/orders/{id}` 응답을 가로채고 페이지 시계를 멈춰 `runFor`로만 진행 — Codex 4f와 같은 방식): 12/12 통과
  - (가) 발급 → paid(영수증) → 66초 동안 pending 응답 → **영수증 유지, 60초 팝업 없음**
  - (나) seq 3 → 61초에 팝업 → seq 4 도착 → **이전 팝업 닫힘** → 56초엔 아직 → 60초에 seq 4 팝업
  - (다) 60초 팝업 중 결제 완료 → 닫힘 / 만료(+30초)가 먼저면 팝업 없음 / 만료(+66초) 전 팝업 → 만료 시각을 넘기면 닫힘
  - 스크린샷 `output/design/shots/payblock-fix-seq3-timeout.png`, `payblock-fix-seq4-waiting.png` (커밋 안 함)
- 관광객 포커스: 잔액 부족(관광객 1, 30,000원) → 결제 버튼이 DOM에서 빠진 상태로 팝업 → Esc → 포커스가 `pay-retry-btn` (통과)
- devnet 거래 0건, 리셋 안 함, 메인 9100·터널 건드리지 않음 (9120은 끝나고 껐다)

### 못 한 것
- 🟡 **기록 실패 때 결제 응답 지연** (`api/pay/[id]/route.ts`, `db.ts` `busy_timeout = 3000`): 다른 연결이 DB를 잠그면 시도 기록이 실패하기까지 최대 3초 결제 응답이 늦어진다 (Codex 실측 3,006ms). 이번 범위 밖 — 시도 기록만 짧은 잠금 대기를 쓰거나 응답 뒤로 미루는 것을 후속으로
- Phantom 실기기 확인은 여전히 안 함 (병합 뒤 촬영 리허설 때)

## 4f 재검수 수정 (2026-12-08, Claude, Orca task `task_bad96122ba97`)

근거: [Codex 4f 재검수 — REJECT 🔴 1건](2026-12-08_codex_rereview-claude-web-payblock.md) (`Trymind0419/codex-review-claude-web`). 수정 커밋 `e5493ed`.

### 고친 것
- 🔴 **영수증이 첫 `paid` 응답에 고정돼 거래 링크·금고 잔액이 안 보임**
  - `src/web/src/lib/payWatch.ts` `applyResponse`: `paid`는 여전히 `pending`으로 되돌리지 않는다. 그 뒤 같은 주문의 `paid` 응답은 새 `mergePaid`로 합친다 — 새 응답을 쓰되 영수증에서 이미 값이 있던 필드는 null로 덮어쓰지 않는다. 늦게 채워지는 `tx_signature`·`explorer_url`·`vault_balance_after`가 생기고, 순서가 뒤바뀐 링크 없는 `paid`가 와도 사라지지 않는다
  - `MerchantView.tsx`는 그대로 (`viewOf(watch).receipt`를 쓰므로 자동 반영)
- 🟡 `src/web/src/lib/server/attempts.ts` `safeDetails`: `field` 키를 자료형 검사보다 먼저 허용 목록으로 본다 — `{field: 42}`·`{field: false}`도 버린다
- ADR-016 #5 문구 보강 (이후 `paid`로 영수증 갱신, null로 덮어쓰지 않음)

### 확인 방법
- `cd src/web && bun run typecheck && bun run test && bun run build` → tsc 오류 0, **38/38 통과**(새 1: `pay-watch.test.ts` "링크 없는 paid → 링크 있는 paid → 늦은 pending" — 링크·서명·금고 잔액이 생기고, 늦은 pending과 늦은 링크 없는 paid 뒤에도 유지, 60초 팝업 없음 / `pay-attempts.test.ts`에 `field` 숫자·참거짓 검사 추가), 빌드 성공
- 브라우저 재현은 이번엔 안 함 (순수 함수 테스트로 장면을 그대로 검사). devnet 거래 0건, 리셋 안 함, 메인 9100·터널 건드리지 않음

### 못 한 것
- 위 "4f 검수 수정 → 못 한 것" 그대로 (기록 실패 때 결제 응답 지연, Phantom 실기기)
