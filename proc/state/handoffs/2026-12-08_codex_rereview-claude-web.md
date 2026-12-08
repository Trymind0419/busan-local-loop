현황판 미등록(권한): 담당 경로 `proc/state/handoffs/2026-12-08_codex_rereview-claude-web.md`

# 4b 데모 웹 최종 재검수 인수인계

- 날짜·검수자·브랜치 — 2026-12-08 · Codex · `Trymind0419/codex-review-claude-web`
- 대상 — `Trymind0419/claude-web`의 `d897244`. 첫 검수본 `b0341e4` 이후 26개 파일, 커밋 `cb2c1a5`·`c356364`·`d897244`. 아래 줄 번호는 검수 대상 커밋 기준이다.
- 🟢 최종 판정 — **PASS (통과), 🔴 0건.** 이전 🔴 3건과 RPC 배치 400 회귀를 모두 해결로 판정한다. 중간 REJECT의 근거는 검수 브랜치 `4352505`에 남아 있다.

## 한 것 — 이전 지적 재검수

| 이전 지적 | 판정과 근거 |
|---|---|
| 🔴 1. 외부에서 데모 키 서명 요청 가능 | **해결.** `src/web/scripts/run.sh:26–49`에서 `dev`·`start`가 `APP_HOST`(기본 `127.0.0.1`)로 바인딩한다. `src/web/src/lib/server/http.ts:139–162`와 `src/web/src/app/api/demo/sign/route.ts:12–15`가 루프백 설정·Host·전달 헤더를 확인한다. 실제 `start`의 리스너는 작업대 포트 `127.0.0.1:9130` 하나였고 비루프백 인터페이스 연결은 거부됐다. Cloudflare와 같은 전달 헤더를 붙이는 로컬 역프록시 경유로 `/api/config`가 `demo_sign: false`, `sign`·`platform-withdraw`·`tamper-attempt` 세 곳이 `403 DEMO_LOCAL_ONLY`였다. `APP_HOST=0.0.0.0` 및 `APP_HOST` 없이 직접 시작한 Next.js도 같은 403, `DEMO_MODE=false`는 404였다. 루프백에서는 `src/web/src/lib/server/demo.ts:71–99`대로 최근 발급한 결제·예치만 서명됐다. 관광객 결제 메시지가 그대로이고 두 서명 칸이 채워진 것, 바뀐 거래·다른 역할 키·이미 사용한 가게 거래의 400을 확인했다. |
| 🔴 2. «보상 없이 결제» 뒤 조건이 바뀌어도 바로 서명 | **해결.** `src/web/src/app/tourist/pay/[orderId]/PayView.tsx:90–105,144–181`에서 금고 회복을 반영하고, 거래 응답의 `on_course`·`expect_reward`가 클릭 당시 조건과 다르면 서명 호출 전에 돌아온다. Orca 브라우저에서 가게 B 2,000원 주문의 미리보기만 `budget_short`로 두고 «보상 없이 결제»를 눌렀다. 서버는 충분한 테스트 금고 잔액을 읽어 `true/true`로 응답했다. 첫 클릭은 `POST /api/pay?reward=0` 한 건만 보냈고, 화면에 «결제 조건이 바뀌었습니다»와 예상 포인트 40이 나왔다. 실제 미리보기로 되돌린 뒤 두 번째 클릭에서 처음으로 데모 서명을 요청했고, 가짜 RPC로 전송 후 «온체인 확인 중»을 표시했다. |
| 🔴 3. 공동 서명 직전 제작자 계정과 주문 민트 대조 누락 | **해결.** `src/web/src/lib/server/pay.ts:149–151,219–256`에서 주문·배치·Config 민트와 제작자 정산·토큰 PDA를 포함한 18개 계정 및 두 서명자를 대조한 뒤 서명한다. `src/web/src/lib/server/demo.ts:236–239`의 변조 시험도 같은 검사를 거친다. `src/web/tests/invariants.test.ts:78–141`의 정상 거래 2건과 거절 8건이 모두 통과했다. 다른 제작자 PDA, 주문 민트 불일치, Config 민트 불일치는 각각 `INTERNAL`이었다. |
| RPC 배치 요청 400 | **해결.** `src/web/src/lib/server/http.ts:104–114`의 객체 전용 파서는 유지했다. `src/web/src/app/api/rpc/route.ts:59–105`가 본문을 직접 읽고 단건 객체와 1~5건 배열을 검사해 원래 모양으로 전달한다. `getSignatureStatuses` 단건과 `getSignatureStatuses`·`getTransaction`의 2건 배치 모두 HTTP 200이었고, 배열이 upstream까지 전달돼 응답 ID 2개가 유지됐다. 빈 배열·6건 배열은 400, 20KB 본문은 413, 허용 밖 메서드와 빈 서명 배열은 각각 `-32601`·`-32602`였다. 주문 API의 `null`도 400이었다. |

정상 웹 결제 경로의 배치 의존성은 없다. Orca에서 재승인 뒤 받은 테스트 전송과 후속 상태 조회를 RPC 수신 기록과 대조하니 각각 단건 `sendTransaction`과 단건 `getSignatureStatuses`였다. 실패 상세 조회도 `src/web/src/lib/client/chain.ts:71–92`에서 단건 `getTransaction`을 호출한다. `src/web/src/components/Providers.tsx:119–135`의 지갑 코드는 서명만 받는다. 오너가 결제에 사용한 기본 카메라 → Phantom Solana Pay QR은 `/api/pay`로 거래를 받는 별도 경로다. 따라서 배치 400의 영향은 배열을 직접 보내는 RPC 호출자에게 있었다.

## 🟡 미반영 3건과 시연 1~6 촬영 영향

| 항목 | 영향과 촬영 조건 |
|---|---|
| 가게 QR 패널의 폴링 순서 | `src/web/src/app/merchant/MerchantView.tsx:324–339`는 다른 주문의 응답을 걸러낸다. 같은 주문에서 폴링이 겹치면 응답 순서에 따라 영수증이 잠깐 사라질 수 있다(`src/web/src/lib/client/hooks.ts:13–26`). 시연 2·4는 완료 영수증과 거래 링크가 표시된 뒤 녹화 구간을 잡으면 진행할 수 있다. 예치·인출·추천 기준을 확인하는 시연 1·5·6은 이 QR 상태에 의존하지 않는다. |
| 실패한 이번 제출과 기존 영수증 | `PayView.tsx:76–84,184–195`에서 주문이 이미 완료됐으면 기존 영수증이 표시된다. 두 지갑이 경쟁하거나 중복 시도할 때 이번 제출 결과가 그 영수증으로 오인될 수 있다. 시연 3은 같은 QR의 서버 거절 `409 ORDER_ALREADY_PAID`와 기존 영수증을 구별해 보여야 한다. 일반 웹 화면에서 이미 완료된 QR을 다시 열면 영수증만 보이고 재제출 버튼은 없다(`PayView.tsx:308–312,350–364`). `DEMO_SKIP_PRECHECK=true`로 같은 30,000원 거래를 다시 조립하면 관광객 1의 잔액은 10,000원이므로 `INSUFFICIENT_TOKEN`이 중복 검사보다 먼저 난다(`pay.ts:59–89`). 프로그램의 중복 거절 화면까지 찍으려면 시연 1~6의 잔액 흐름과 분리한 소액 주문에서 거절 확인 버튼을 사용한다. 변조·만료 시험은 각각 별도 주문으로 찍을 수 있다. |
| 제작자 건별 목록의 즉시 일치 | `src/web/src/lib/server/reads.ts:125–146`은 누적 금액·건수를 체인에서, 건별 목록을 SQLite 완료 행에서 읽는다. `src/web/src/lib/server/orders.ts:397–409,413–427`에 따라 개별 주문 조회가 완료 행을 채운다. 시연 2·4에서 가게의 QR 패널을 열어 영수증을 확인한 다음 제작자 화면으로 넘어가면 두 건이 반영된 상태를 찍을 수 있다. QR을 먼저 닫으면 목록이 비어 있을 수 있다. |

시연 5의 플랫폼 인출 거절은 `src/web/src/lib/server/demo.ts:184–198`과 `MerchantView.tsx`의 `verified` 처리에서 `6006`과 금고 잔액 불변이 함께 확인될 때만 성공 장면으로 표시한다. 검수에서는 실제 인출 엔드포인트를 devnet으로 호출하지 않았다.

## 🟡 이번 수정에서 찾은 추가 결함

- `src/web/src/app/api/rpc/route.ts:101–104`는 직렬화된 JSON 전체에 URL 가림을 적용한다. 정상 upstream JSON의 오류 메시지에 큰따옴표로 감싼 예시 URL을 넣자 실제 `scrub()`이 따옴표 앞의 이스케이프를 제거했고 `JSON.parse`가 실패했다. 해당 응답에서 클라이언트가 오류 코드나 로그를 잃는다. JSON을 파싱한 뒤 문자열 값에서 URL을 가리고 다시 직렬화하면 보존할 수 있다. 단건 전송·조회와 정상 배치 응답에는 이 문제가 관측되지 않았다.
- `src/web/scripts/smoke-demo-sign.mjs:6–7`에서 인수인계에 적힌 `node src/web/scripts/smoke-demo-sign.mjs src/web`는 `createRequire()`에 상대 경로를 넘겨 `ERR_INVALID_ARG_VALUE`로 종료한다. 절대 경로와 작업대 포트를 넘기면 작성자의 서명 스모크 검사가 통과한다. 스크립트에서 `path.resolve(webDir, "package.json")`로 처리하면 문서에 적힌 명령도 실행된다.

## 확인 방법

- `git diff --check b0341e4..d897244` 통과. 차이에 `src/anchor/`·`src/shared/`·3a 스크립트와 테스트 변경은 없다. 대상 커밋을 검수 작업대의 Git 제외 `output/`에 풀어 설치·빌드했다. 유효한 거래가 외부로 나갈 수 없도록 임시 키·별도 SQLite와 작업대 `RPC_PORT=8929`의 로컬 응답기를 썼다.
- `cd src/web && bun run test`에서 **10/10**, `bun run typecheck` 및 `bun run build` 성공. `package.json:5,13`의 `type: module`과 테스트 진입점으로 실행했다. 빌드에는 기존 `src/shared/env.ts` 파일 추적 경고 2개와 Node SQLite 실험 기능 경고가 남는다.
- `SOLANA_CLUSTER=localnet bun run start`와 작업대 포트로 위 API를 확인했다. 가게·관광객 서명 스모크는 복사본 루트에서 `node src/web/scripts/smoke-demo-sign.mjs "$PWD/src/web" "http://127.0.0.1:$APP_PORT"`로 실행했다. 검수 종료 뒤 Orca 탭과 서버·RPC를 닫고 포트에 리스너가 없는 것을 확인했다.
- 현황판 등록·해제는 공용 Git 폴더의 쓰기 제한으로 종료코드 3이었다.

## 못 한 것

- `d897244`에서 공개 cloudflared 터널을 새로 열지는 않았다. 로컬 역프록시에서 터널에 해당하는 헤더를 넣어 검사했고, 실제 공개 터널의 403은 작성자 인수인계의 `cb2c1a5` 기록을 참조했다.
- 오너가 기본 카메라로 Phantom 결제를 완료했고 거래 메시지가 유지된 사실은 작성자 인수인계 §Phantom을 그대로 인용했다. 오너가 생략한 인앱 브라우저·Wallet Adapter 서명·승인 시간·만료 QR 확인은 이 재검수에서도 열어 두었다.
- 전체 devnet 시연을 재촬영하지 않았다. devnet 거래 전송 **0건**, `demo:reset` 실행 **0회**. 이번에 브라우저가 제출한 거래는 로컬 응답기에서만 처리했다.

## 다음

1. 통합 담당은 오너가 병합을 승인하면 검수 결과를 전달한다. 시연 3에서 서버의 중복 거절과 프로그램의 중복 거절을 어느 화면으로 보여 줄지 촬영 순서에 표시한다.
2. 작성자는 RPC 응답에서 JSON 구조가 유지되도록 URL을 가리고, 서명 스모크가 문서의 상대 경로로도 실행되게 한다.

## 오너 요약

- **PASS.** 세 가지 병합 차단 결함과 RPC 배치 회귀를 닫았고 웹 단위 테스트 10개가 통과했다.
- 보상 조건이 바뀐 첫 클릭은 서명 없이 멈췄다. 다시 승인한 뒤 웹이 보낸 전송과 상태 조회는 각각 단건 RPC였다.
- 시연 3의 기존 30,000원 QR은 서버의 중복 거절 증거로 쓰고, 프로그램 거절 화면이 필요하면 별도 소액 주문을 쓴다. devnet 촬영 상태는 그대로다.
