# 3b 데모 웹 — Codex 검수 REJECT 수정 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · claude · `Trymind0419/claude-web` — 커밋 `cb2c1a5`(서버 쪽 🔴1·🔴3), `c356364`(🔴2·🔴1 보강·🟡·명세), `d897244`(인수인계 2개 + `src/web/scripts/smoke-demo-sign.mjs`), 재검수 후속 커밋(거절 확인 버튼 시뮬레이션 전용 — 맨 아래 "재검수 후속" 절)
- 단계: 2(개발) 수정 → 4b 재검수(지휘자가 Codex에 맡김)
- 검수 결과 파일: `Trymind0419/codex-review-claude-web` 커밋 `002c385`의 `proc/state/handoffs/2026-12-08_codex_review-claude-web.md` (판정 REJECT, 🔴 3건). 재검수 중 Codex가 `cb2c1a5`에 낸 추가 지적 2건(0.0.0.0 바인딩, `readJson` 배열 거절로 RPC 묶음 깨짐)도 함께 고쳤다.
- 결정 기록: [ADR-015](../../spec/decisions/ADR-015_데모서명보조_접근경계_보상조건재승인.md) (Accepted)
- 같은 날 Phantom 실기기 점검 결과는 [2026-12-08_claude_web.md](2026-12-08_claude_web.md) §Phantom.

## 한 것 — 지적별 처리

### 🔴 치명적 결함

| # | 지적 | 처리 | 바뀐 곳 |
|--:|---|---|---|
| 1 | 공개 터널에서도 데모 지갑을 서버가 대신 서명한다 | **고침.** ① 1차 경계 = TCP 리스너: `run.sh`가 `APP_HOST`(기본 `127.0.0.1`)에만 바인딩, 서버는 `APP_HOST`가 루프백일 때만 데모 서명을 연다 (`0.0.0.0`·`run.sh` 없이 켜면 늘 403). ② 같은 PC 안의 터널 요청은 Cloudflare 헤더·Host로 걸러 `403 DEMO_LOCAL_ONLY` (`/api/demo/sign`·`platform-withdraw`·`tamper-attempt`). ③ 서명은 **서버가 120초 안에 발급한 그 거래**만: 관광객은 `order_attestations`에 해시가 있는 단일 `pay`, 가게는 `POST /api/merchants/{id}/tx`가 그 가게·그 동작으로 발급한 단일 `deposit`/`withdraw`(한 번 쓰면 지움). ④ `/api/config`의 `demo_sign`(요청별)이 `false`면 화면이 데모 지갑·플랫폼 인출·변조 버튼을 숨긴다 | `src/web/src/lib/server/http.ts`(`boundToLoopback`·`isLoopbackRequest`·`requireLoopback`), `demo.ts`(`assistSign`·`buildMerchantTx`), `app/api/demo/{sign,platform-withdraw,tamper-attempt}/route.ts`, `app/api/config/route.ts`, `reads.ts`, `types.ts`, `components/Providers.tsx`, `app/merchant/MerchantView.tsx`, `scripts/run.sh`, `scripts/tunnel.sh` |
| 2 | «보상 없이 결제»를 눌렀는데 보상 거래가 바로 서명·전송될 수 있다 | **고침.** 웹 결제 화면이 `POST /api/pay`의 `on_course`·`expect_reward`를 버튼을 누를 때 화면이 보여 준 조건과 비교한다 ("결제" = 미리보기 `reward`→`true/true`, `off_course`→`false/false` / "보상 없이 결제" = `true/false`). 다르면 서명하지 않고 주문을 다시 읽어 "결제 조건이 바뀌었습니다 — {message}" 배너. 폴링에서 미리보기가 `reward`·`off_course`로 회복되면 무보상 제안을 거두고 `ready`로. 서명 대기 배너에 "승인할 내용: {message}". 폴링 역순 응답 무시, 결제 버튼 중복 방지 | `app/tourist/pay/[orderId]/PayView.tsx` |
| 3 | 플랫폼 공동 서명 직전 검사가 제작자 PDA와 주문 민트를 대조하지 않는다 | **고침.** `assertInvariants`가 `pay` 계정 18개를 서버가 따로 계산한 기대값과 모두 대조(제작자 PDA는 5단계에서 정한 제작자 기준), 민트 = 주문 행 = 배치 파일 = 체인 Config, 수취 계정 = 가게 ATA, 서명자 2명. 변조 시연도 같은 검사를 통과한 거래에만 서명한 뒤 바꾼다. 단위 테스트 10개 | `lib/server/pay.ts`, `demo.ts`(`tamperAttempt`), `src/web/tests/invariants.test.ts`, `src/web/package.json`(`type: module`, `test` 스크립트) |

### 🟡 개선 권장

| 지적 | 처리 |
|---|---|
| RPC 프록시 공개 사용 범위 (`api/rpc/route.ts`) | **고침.** 허용 메서드를 화면(`lib/client/chain.ts`)이 실제로 쓰는 `sendTransaction`·`getSignatureStatuses`·`getTransaction` 3개로 줄였다. 메서드별 인자 검사, 본문 16KB(413), 묶음 1~5건, 클라이언트당 분당 120건(429), upstream 15초(502), upstream HTTP 오류 본문은 돌려주지 않고 정상 응답도 URL을 `<rpc>`로 가린다. `cb2c1a5`의 `readJson` 배열 거절로 깨졌던 묶음 요청은 RPC 라우트가 본문을 직접 파싱해 복구. **남은 것**: Phantom 실기기에서 Wallet Adapter가 dApp RPC를 부르는지는 점검 5번을 생략해 확인 못함 (웹 화면의 서명은 `signTransaction`만 쓰고 전송은 화면이 하므로 지갑이 이 중계를 쓸 일은 없다고 본다) |
| 인출 권한 확인의 결과 판정 (`demo.ts`, `MerchantView.tsx`) | **고침.** 응답에 `verified` = 거절 && 오류 `6006` && 전후 금고 잔액 같음. 화면은 `verified`일 때만 초록 "거절됨 … (그대로)"·"인출 시도 뒤에도 그대로", 그 밖의 실패는 노란 "확인 실패 — 다시 시도", 성공하면 빨간 경고. 금액은 1 이상의 안전 정수만 |
| 영수증 동기화 (`orders.ts`) | **대부분 고침.** `OrderRecord`의 가게·주문 번호·금액·만료를 DB와 대조한 뒤에만 `paid` 저장(다르면 `500 INTERNAL` 진단). 결제 거래 찾기는 `pay`의 `order_record` 계정(16번째)이 이 주문 PDA인지까지 본다. 서명 조회 예외에도 영수증을 먼저 주고 다음 조회에서 재시도. 결제 화면은 역순 폴링·중복 요청을 막았다. **안 고침**: 가게 QR 패널의 폴링 순서 보호, "현재 제출분 실패 vs 기존 완료 영수증" 구분 표시 — 화면(디자인) 작업과 겹쳐 다음 단계로 미룸 |
| 3b 사전 검사 시연 순서 (`pay.ts:50`) | **코드는 그대로(의도된 동작)**, 촬영 안내로 처리. 스위치를 켜도 지갑·토큰·SOL 검사는 남으므로, 같은 30,000원 주문 재결제는 관광객 1 잔액 부족으로 `INSUFFICIENT_TOKEN`이 먼저 난다. 프로그램의 `already in use` 거절을 찍으려면 **잔액 안의 소액 주문을 결제한 뒤 그 주문을 다시** 결제한다. 기본 모드의 `409 ORDER_ALREADY_PAID` 장면은 그대로 된다. `DEMO_SKIP_PRECHECK=true`인 서버를 공개 환경으로 열지 않는다 |
| 입력·계약 경계 | **고침.** `readJson`은 JSON 객체만(`null`·배열·숫자 400). `GET /api/tourist/course` 지갑 형식 400. 주문 번호 u64 상한(`isU64String`). 가게 거래·플랫폼 인출 금액은 안전 정수. `buildPay`는 DB로 답할 수 있는 확인(`paid`·만료) 뒤에 체인을 읽는다 |
| 제작자 내역과 DB 초기화 (`reads.ts:123`, `db.ts:173`) | DB 시드: **고침** — `BEGIN IMMEDIATE` 안에서 시드 필요 여부를 다시 본다. 테이블 이름 보간은 고정 목록뿐(주석). 제작자 화면의 누적(온체인)과 건별 목록(DB 완료 캐시)이 잠깐 다를 수 있는 점: **안 고침** — 건별 목록을 맞추려면 제작자 조회마다 그 코스 가게의 대기 주문을 모두 체인에서 읽어야 해 RPC가 늘어난다. 개별 주문·가게 화면 폴링이 곧 캐시를 채우므로 시연 흐름에서는 맞춰진다 |
| 예외 응답·원문 로그 | **고침.** 변조 시연 `reason`·RPC·주문 동기화 로그를 `scrub()`(URL 가림)을 거쳐 내보낸다. 기존 `errorInfo`도 `scrub` 사용 |

### 명세와 구현의 차이 (Codex 판단표) — 모두 명세에 반영

| 항목 | 반영 |
|---|---|
| `POST /api/merchants/{id}/tx` | [reads §3](../../spec/api/reads.md): 요청·서명 없는 응답·`WALLET_MISMATCH` 409·발급 해시 120초 |
| `POST /api/rpc`·`rpc_url` | reads §0: 같은 출처 중계, 허용 메서드·인자·크기·빈도·시간·오류 규칙 |
| `/api/demo/sign`·`/api/demo/wallets` | ADR-015 + reads §6: 접근 경계, 요청·응답, 역할별 확인 표, 비활성 시 404 |
| `POST /api/pay` 추가 필드 | [solana_pay §3](../../spec/api/solana_pay.md): `on_course`·`expect_reward`·`order_record`·`blockhash`·`last_valid_block_height`·`message_sha256`. §5 불변식 6항목, §6 재승인, §7 Phantom 실측 |
| 무보상 결제의 재방문 건수 포함 | 현행 규칙으로 수용 (변경 없음) |

그 밖에 `orders §3.1`(동기화 대조·서명 찾기 조건)을 고쳤다.

## 못 한 것
- 가게 QR 패널의 폴링 순서 보호, 실패한 이번 제출과 기존 완료 영수증의 구분 표시 (위 🟡, 디자인 단계와 함께).
- 제작자 건별 목록의 즉시 일치 (위 🟡).
- `c356364` 뒤 실제 cloudflared 터널로 `/api/demo/sign` 403을 다시 찍지는 않았다. `cb2c1a5`에서 실제 터널로 403을 확인했고, `c356364`에서는 같은 Cloudflare 헤더를 붙인 요청으로 `demo_sign: false`·403을 확인했다.
- Phantom 점검 2·5·6번, 7번의 만료 QR (오너가 생략·측정 못함).

## 다음 에이전트가 할 일
1. **Codex(지휘자가 맡김)**: `cb2c1a5`·`c356364` 재검수 (끝남), 그리고 재검수 후속 커밋의 거절 확인 버튼(`PayView.tsx` `probe`, `chain.ts` `simulateUnsigned`, `api/rpc/route.ts`) 확인. 볼 곳: `lib/server/pay.ts` `assertInvariants`, `lib/server/http.ts` 루프백 판정과 `run.sh`의 `APP_HOST`, `lib/server/demo.ts` `assistSign`, `PayView.tsx`의 `payAttempt` 비교, `api/rpc/route.ts`.
2. **지휘자**: 재검수 통과 뒤 오너 허락을 받아 `main` 병합. 디자인 수정은 별도 작업대에서(이 브랜치는 디자인을 건드리지 않았다).
3. **오너(촬영 직전)**: `demo:reset --new-cast` (이 작업에서는 하지 않았다). 정상 결제는 Phantom + 휴대폰 기본 카메라, 거절·재승인 장면은 웹 결제 화면.

## 함정·결정
- **웹 서버는 이제 `127.0.0.1`에만 바인딩된다.** 같은 와이파이 기기에서 `http://<PC IP>:포트`로 열려면 `APP_HOST=0.0.0.0 bun run dev` — 그때 데모 서명·플랫폼 인출 시도·변조 시연은 꺼진다(의도). 휴대폰은 cloudflared 터널(`tunnel.sh`, 이제 `http://127.0.0.1:<APP_PORT>`로 연결)로 들어온다. WSL2에서 Windows 쪽 브라우저(Orca 브라우저 포함)의 `localhost:9120`은 그대로 열린다 (확인함).
- **`src/web/package.json`에 `"type": "module"`을 넣었다.** 테스트를 tsx로 돌리면 web 코드가 CJS로 읽혀 `src/shared/tx.ts`의 `import anchor from "@anchor-lang/core"`가 깨졌기 때문. web에는 CJS 전용 파일(`require`·`__dirname`·`module.exports`)이 없고, `bun run build` 성공을 확인했다.
- 화면의 재승인 비교는 `reward_preview`를 기준으로 한다. "결제 시도 (거절 확인용)" 버튼(스위치 켤 때만)은 **시뮬레이션만** 한다 (아래 "재검수 후속" — 처음엔 서명·전송까지 해서 Codex가 REJECT).
- 루프백 판정은 Next.js 라우트 핸들러가 소켓 주소를 주지 않아 리스너 바인딩 + 헤더로 한다 (ADR-015 대안).
- 데모 서명의 "서버 발급" 목록(가게 거래)은 프로세스 메모리에 있다. 서버를 다시 켜면 비므로 그 전에 받은 가게 거래는 다시 눌러야 한다.
- **에이전트 쪽 함정**: Claude Code의 백그라운드 명령은 기본 30분 제한이 있어 dev 서버·터널이 점검 도중 꺼졌다(서버 수십 초 중단, 터널 주소 바뀜). 오래 띄울 서버·터널은 최대 제한(2시간)으로 켜고, 터널을 다시 켜면 주소가 바뀐다는 것을 먼저 알린다.
- 점검 중 dev 서버가 수정 중인 파일을 바로 읽어 `POST /api/pay` 500이 났다. 점검·시연 중에는 서버가 읽는 파일을 고치지 말고 복사본에서 준비한다.

## devnet 상태 변화 (이 수정 작업 중)
- 오너 Phantom Account 1 `3Fex…zdy3`에 플랫폼 키·민트 권한으로 SOL 0.2·토큰 15,000 지급 ([Fund](https://explorer.solana.com/tx/OWNER_TX_HIDDEN?cluster=devnet)).
- 오너 점검 결제 1건: Account 1 → 가게 B 2,000 (보상: 광고비 200 → 제작자 80·포인트 40·플랫폼 80, 신규) ([Pay](https://explorer.solana.com/tx/OWNER_TX_HIDDEN?cluster=devnet)). 영수증 값으로 계산하면 B 금고 50,000 → 49,800, 제작자 에스크로 1,400 → 1,480, 플랫폼 몫 1,400 → 1,480, 포인트 준비금 700 → 740 (체인에서 다시 읽지는 않았다).
- 스모크 테스트는 서명만 하고 보내지 않았다. 플랫폼 인출 시도·변조 시연은 preflight에서 거절되어 체인에 남지 않는다. → `demo:reset --new-cast`로 정리된다.

## 확인 방법
```
cd src/web && bun run typecheck      # 오류 없음
cd src/web && bun run test           # assertInvariants 10개 통과
cd src/web && bun run build          # 성공 (src/shared/env.ts 파일 추적 경고는 기존 것)
cd src/web && bun run dev            # [web] host=127.0.0.1 port=9120 … , ss -ltn → 127.0.0.1:9120 만
node src/web/scripts/smoke-demo-sign.mjs src/web   # (저장소 루트, 서버 켠 상태) 10줄 모두 OK
```
2026-12-08 `c356364`에서 실제로 돌린 결과 (devnet, 거래 전송 없음):
- 리스너 `127.0.0.1:9120`. LAN IP(`10.214.x.x:9120`)로 `Host: localhost`를 꾸며 접속 → 연결 거부.
- `GET /api/config` 로컬 `demo_sign: true`, `cf-connecting-ip` 붙이면 `false`. `cf-ray` 붙인 `POST /api/demo/sign` → `403 DEMO_LOCAL_ONLY`.
- 본문 `null`·`[1]` → 400, `GET /api/tourist/course?wallet=abc` → 400, `GET /api/orders/99999999999999999999` → 400.
- 데모 서명 스모크 (저장소 루트에서 `node src/web/scripts/smoke-demo-sign.mjs src/web`, 서버를 켠 상태. 결과 줄마다 `OK`/`NG`): 서버 발급 `pay`에 관광객 2 서명 200(메시지 같음, 서명 2자리 채움) · blockhash를 바꾼 거래 400 · 다른 관광객 키 400 · 서버 발급 `deposit`에 가게 B 서명 200 · 같은 거래 재사용 400 · 다른 가게 키 400 · 발급 안 된 `withdraw` 400 · 금액 2^53 400 · 다른 지갑 409.
- `/api/rpc`: 단건·묶음 2건 정상, `getBalance` `-32601`, 빈 서명 배열 `-32602`, 묶음 6건 400, 20KB 본문 413, 잘못된 거래는 upstream JSON-RPC 오류 그대로(200).
- `POST /api/demo/platform-withdraw` → `rejected: true, verified: true, 6006 Unauthorized, 3,000 → 3,000`. `POST /api/demo/tamper-attempt` → `rejected: true`(signature verification).
- 🔴2 화면 확인 (Orca 브라우저, `localhost:9120/tourist/pay/<B 2,000 주문>`, 데모 관광객 2): 폴링 응답만 `budget_short`로 바꿔 "보상 없이 결제"를 띄우고 누름 → 서버는 예산이 충분해 `expect_reward: true`로 조립 → 화면이 **서명 요청 없이** "결제 조건이 바뀌었습니다 — 광안리 등대 소품샵 2,000원 · 예상 적립 포인트 40 …" (나간 요청은 `POST /api/pay?reward=0` 하나). 폴링을 실제 값으로 되돌리자 "광고 예산이 다시 충분해져 보상 결제로 바뀌었습니다" + 예상 포인트 40 + "2,000원 결제" 버튼.
- `.next/static`에 `helius`·`api-key` 문자열 없음, 스모크 서버 로그에도 없음.

## 재검수 후속 — 촬영용 거절 확인 버튼 (d897244 지적)

- 검수 결과 파일: `Trymind0419/codex-review-claude-web` 커밋 `68fc371`의 `proc/state/handoffs/2026-12-08_codex_rereview-claude-web-followup.md` (판정 REJECT, 🔴 1건). 데모 서명 경계·일반 결제 재승인·RPC 묶음·공동 서명 검사는 통과.
- 지적: "결제 시도 (거절 확인용)"(`DEMO_SKIP_PRECHECK=true`일 때만)이 보상 조건 비교 없이 서명·전송해, 예산이 회복된 상황이면 정상 보상 결제에 서명을 요청한다.
- 처리: **고침.** 버튼은 `POST /api/pay/{id}`로 받은 거래를 **서명·전송 없이 시뮬레이션만** 한다 (`simulateTransaction`, `sigVerify: false`, `replaceRecentBlockhash: false`). 거절되면 지금과 같은 오류 표 문구("프로그램이 거절함: …"), 통과하면 결제하지 않고 "프로그램이 이 거래를 거절하지 않습니다 — 조건이 바뀌었습니다 (서버 message). 보내지 않았습니다…"를 보이고, 주문이 `pending`이면 `ready`로 돌려 정상 결제 버튼(보상 조건 비교를 거치는 경로)에서 따로 승인받게 한다.
- 바뀐 곳: `src/web/src/lib/client/chain.ts`(`simulateUnsigned`), `src/web/src/app/tourist/pay/[orderId]/PayView.tsx`(`probe`), `src/web/src/app/api/rpc/route.ts`(`simulateTransaction` 허용 — 설정 키 `encoding`·`sigVerify`·`replaceRecentBlockhash`·`commitment`·`minContextSlot`만, `accounts` 등 거절), `src/web/scripts/smoke-probe-sim.mts`(새 점검 스크립트), 명세 [solana_pay §6·§6.1](../../spec/api/solana_pay.md), [reads §0·§7](../../spec/api/reads.md).
- 확인 (2026-12-08, devnet 새 거래 0건):
  - `bun run typecheck` 오류 없음, `bun run test` 10개 통과, `bun run build` 성공.
  - `/api/rpc`: `simulateTransaction` + `accounts` 설정 → `-32602`, 설정이 배열 → `-32602`, `getLatestBlockhash`는 여전히 `-32601`.
  - `cd src/web && node --import tsx scripts/smoke-probe-sim.mts "$PWD" http://127.0.0.1:9120 tourist_2 1796690625724000` (서버 `DEMO_SKIP_PRECHECK=true`): 예산 충분 주문 → `ok` · 3초 주문 만료 뒤 → `6001` "주문이 만료되었습니다" · 이미 결제된 주문 → `already in use`(이 주문의 `order_record`) "이미 결제된 주문입니다" · 중계로 나간 메서드는 `simulateTransaction`뿐 · 주문은 `pending` 그대로. 5줄 모두 OK.
  - Orca 브라우저 (`localhost:9120/tourist/pay/<B 1,000 주문>`, 데모 관광객 2, 조회 응답만 `budget_short`로 고정 → 버튼을 누르는 순간 해제해 "그사이 예산 회복"을 재현): "보상 없이 결제" 제안 화면에서 거절 확인 버튼 → 서버 요청은 `POST /api/pay` 1건 + `POST /api/rpc` 1건, **`/api/demo/sign` 0건·`sendTransaction` 0건**, 화면은 안내 배너 + "1,000원 결제" 버튼(`ready`), 주문 `pending` 그대로.
- 못 한 것: 프로그램 `6002`(예산 부족) 거절을 시뮬레이션으로 직접 보지는 않았다 (금고를 광고비 아래로 줄여야 해 devnet 상태가 바뀐다). 오류 번호 → 문구 변환은 전송 경로와 같은 `describeFailure`를 쓴다. 촬영 전 리허설에서 가게 금고를 줄인 뒤 한 번 확인한다.
- 함정(브라우저): 이 점검 중 Orca 브라우저 탭 하나가 dev 서버와 새로고침 루프에 빠져(약 0.25초마다 "Compiled → 페이지 재요청", 화면은 머리글만) 결과를 볼 수 없었다. 그 탭을 닫자 멈췄고, 새 탭에서는 같은 코드가 정상으로 그려졌다. 같은 증상이면 탭을 닫고 새로 연다.

## 최종 확인 후속 — RPC 시뮬레이션 중계 범위 (f66dc8a 지적)

- 검수 결과 파일: `~/orca/workspaces/solana_proj/codex-review-claude-web/proc/state/handoffs/2026-12-08_codex_confirm-claude-web-f66dc8a.md` §🔴 (판정 REJECT 🔴 1건. 거절 확인 버튼의 서명·전송, 조건 재승인, 데모 서명 경계, RPC 단건·묶음은 해결·통과).
- 지적: `/api/rpc`의 `simulateTransaction`이 설정 키만 보고 요청 원문을 upstream에 넘겼다. 터널로도 `sigVerify: true`·`replaceRecentBlockhash: true`가 그대로 갔고, 서버가 발급하지 않은 아무 거래나 우리 RPC 키로 시뮬레이션할 수 있었다.
- 처리: **고침** (Codex 제안 세 가지 모두).
  1. 서버의 `DEMO_SKIP_PRECHECK`가 `true`일 때만 허용, 아니면 `-32601`.
  2. 서버가 120초 안에 발급한 결제 거래만: 직렬화된 거래에서 메시지 바이트(shortvec 서명 수 + 64바이트 × n 뒤)를 꺼내 SHA-256 → `order_attestations.message_sha256`(`POST /api/pay`가 남김)에 있어야 한다. 아니면 `-32602`.
  3. 요청 설정 값은 버리고 `{ encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" }`로 덮어쓴다. upstream에는 원문 대신 검사한 요청을 다시 직렬화해 보낸다 (묶음 모양·id 유지). `accounts`·`innerInstructions`·배열 설정·`encoding` base64 외·2,000자 초과는 그대로 `-32602`.
- 바뀐 곳: `src/web/src/lib/server/rpcGuard.ts`(새 파일, `checkSimulate`·`wireMessageBytes`), `src/web/src/app/api/rpc/route.ts`, `src/web/tests/rpc-guard.test.ts`(새 테스트 7개), 명세 [reads §0](../../spec/api/reads.md)(범위 행 추가), [solana_pay §6](../../spec/api/solana_pay.md)(한 줄 — 서버가 설정을 강제한다는 연결).
- 확인 (2026-12-08, devnet 새 거래 0건, `demo:reset` 안 함):
  - `bun run typecheck` 오류 없음, `bun run test` 17개 통과(기존 10 + 새 7), `bun run build` 성공.
  - 단위 테스트: 직렬화 거래의 메시지 해시 = `serializeMessage()` 해시(서명 칸과 무관) · 요청이 `sigVerify`·`replaceRecentBlockhash`를 `true`로 보내도 결과 설정은 `false` · 설정 없어도 서버 설정을 붙임 · 스위치 꺼짐 `-32601` · 발급 안 된 거래 `-32602` · `accounts`·`innerInstructions`·배열 설정·base58·3개 인자·2,004자·base64 아님·숫자·빈 배열·문자열 `-32602` · 잘린 거래 거절.
  - 실서버(스위치 켬): 발급 거래 + `{sigVerify: true, replaceRecentBlockhash: true}` → 200·`err: null` (그대로 갔다면 upstream이 두 옵션 동시 사용이나 빈 관광객 서명으로 거절했을 것) · 터널 헤더(`cf-connecting-ip`·`cf-ray`)로 같은 요청 → 200·`err: null` · 발급 안 된 거래(터널 헤더) → `-32602` "서버가 방금 발급한 결제 거래만 시뮬레이션합니다" · 묶음(시뮬레이션 + `getSignatureStatuses`) 200·id 10·11 유지 · `accounts` → `-32602` · 주문 `pending` 그대로. `scripts/smoke-probe-sim.mts` 5/5 OK 그대로.
  - 실서버(스위치 끔): 발급 거래 시뮬레이션 → `-32601`, `getSignatureStatuses`는 200.
- 안 고친 것: Codex 문서의 🟡 두 항목(`route.ts`의 응답 `scrub()` 문자열 가림, `smoke-demo-sign.mjs` 상대 경로)은 이번 지시 범위(🔴 1건만) 밖이라 그대로 두었다.
