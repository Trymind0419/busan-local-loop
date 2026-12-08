# 3c 브랜드·소개 홈페이지·시연 화면 디자인 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · Claude(개발) · `Trymind0419/claude-brand` (작업대 `claude-brand`, APP_PORT 9110)
- 단계: 2 개발 끝 → 3 Codex 검수 대기
- 지시서: `proc/plan/orchestration/3c_claude_design.md` (지휘자 메일로 3c_claude_brand.md를 대신함)
- 커밋: `f224f14` 브랜드 토큰 → `5af5140` 소개 홈페이지 ①~⑦ → `190a27f` 시연 화면. main(`35cc8a2`, 3f 포함) 병합 뒤 작업, 그 뒤 main 변화 없음

## 한 것 (바뀐 파일 경로)

**1. 브랜드 (`f224f14`)**
- `src/web/public/brand/` 로고(심볼·워드마크·가로, 밝은/어두운), 파비콘, 앱 아이콘(512/256/180), 토큰 아이콘(512/256)
- `src/web/public/icon.png` = 새 앱 아이콘 256px (Phantom 승인 화면 아이콘, `payMetadata` 경로는 그대로)
- `src/web/public/fonts/PretendardVariable.woff2` + `Pretendard-LICENSE.txt` (OFL 1.1, 패키지 추가 없음)
- `src/web/src/app/globals.css` `:root` 디자인 토큰, `src/web/src/app/layout.tsx` 제목·아이콘·글꼴 미리 읽기
- `proc/spec/design/brand.md` (로고 뜻, 색·대비, 글꼴, 숫자 표기, 움직임, 토큰 이름·기호 제안 "참여형 경제 테스트"·`CHAM`), `proc/spec/README.md`에 design/ 두 줄

**2. 소개 홈페이지 `/` (`5af5140`)**
- `src/web/src/components/landing/Landing.tsx`·`landing.css`·`bay.ts`, `src/web/src/app/page.tsx`
- 시안 B 구간 ①~⑦·문구·움직임을 패키지 없이 옮김 (sticky + 스크롤 진행률 + IntersectionObserver, 축소 움직임 대응). 클래스는 `lp-` 접두사
- ⑥에 "광고 예산이 3,000원보다 적게 남은 가게는 추천에서 잠시 빠지고, 다시 채우면 돌아옵니다" 한 줄 추가. ⑤ 탐색기 링크는 리허설 devnet 거래 `2MHa…9Py3`

**3. 시연 화면 (`190a27f`)**
- 공통: `components/TopBar.tsx`(가로 로고·글자 탭·체인), `components/WalletBar.tsx`(`WalletBar` 지갑 줄 + `DemoTools` 화면 아래 접힌 "시연 도구"), `components/SplitBar.tsx`(배분 막대, 홈페이지 ③ 휴대폰 영수증과 실제 영수증이 같이 씀), `components/art.ts`(그림 경로·그라데이션 대체·짧은 시각), `components/SplitReceiptCard.tsx`, `components/pay-block.css`(스타일만)
- `app/tourist/page.tsx`, `app/tourist/pay/[orderId]/PayView.tsx`, `app/merchant/MerchantView.tsx`, `app/creator/CreatorView.tsx`
- 4b 후속 ④: PayView에 `lastReject`(표시용 상태)를 더해, 이번 시도가 막혔거나 이 화면이 보낸 거래가 그 영수증이 아니면 "이미 결제가 끝난 주문이에요" + "기존 영수증"으로 구분. 성공 표시는 `receipt.tx_signature === lastSig`(서명이 아직 비면 같은 지갑)일 때만
- 4b 후속 ⑤: 제작자 화면에서 온체인 건수 > 목록 건수(목록 20건 미만일 때)면 한 줄 안내 (`creator-list-behind`)
- `proc/spec/design/screens.md` (화면별 바뀐 점·지킨 시연 상태·스크린샷 경로)

## 못 한 것
- `public/art/` 그림이 아직 main에 없다. 첫 화면은 불빛 캔버스, 썸네일·코스 머리는 그라데이션으로 보인다. 그림이 들어오면 코드 변경 없이 바뀌고, 스크린샷만 다시 찍으면 된다
- 결제 완료·이미 끝난 주문·진행 상태 스크린샷은 devnet 잔액을 쓰지 않으려고 같은 부품을 고정 값으로 그린 임시 쪽(커밋 안 함)에서 찍었다. 실제 거래로 본 화면은 아니다
- 토큰 이름·기호(`CHAM`)는 제안만. 체인에 메타데이터를 붙이는 작업은 하지 않았다 (brand.md §8, 방식 결정 필요)
- 4b 후속 ①(`/api/rpc` scrub)·②(smoke 스크립트 경로)는 이 작업 범위(서버·스크립트) 밖이라 손대지 않았다
- 홈페이지 휴대폰 화면 ①·②(코스·결제)는 실제 부품이 아니라 같은 모양의 고정 마크업이다. 배분 막대만 실제 부품(SplitBar)을 쓴다

## 다음 에이전트가 할 일
1. **Codex**: `/cross-review`로 이 브랜치 검수. 특히 PayView의 상태 흐름이 그대로인지(바뀐 것은 `lastReject` 설정과 렌더뿐), `data-testid` 유지, 시연 상태(확인 중 → 성공, 거절, 보상 없이 결제, 3,000 미만 숨김) 표시
2. **지휘자**: 검수 통과 뒤 오너 허락으로 main 병합 → 그림(3e)이 들어오면 홈페이지·관광객 화면 확인 → 촬영 (홈페이지 스크롤 녹화가 영상 앞부분)
3. 촬영 전 `demo:reset`은 지휘자가 한다 (이 작업에서는 하지 않았다)

## 함정·결정
- 시연 화면 CSS는 `globals.css`에 새로 썼고, 홈페이지는 `lp-` 접두사 + `:where(.lp)` 리셋으로 섞이지 않게 했다. 홈페이지 링크 색이 버튼 글자를 덮던 문제는 리셋을 `:where()`로 옮겨 풀었다
- `--muted`는 시안 B의 `#7B8698`(AA 미달)을 `#667180`으로 바꿨다 (brand.md 대비 표)
- 데모 서명 선택은 `DemoTools`(접힘)로 옮겼다. 데모 서명을 쓰는 중이면 위 지갑 줄에 "(데모 서명)"이 보인다. `demo_sign`이 꺼진 환경(휴대폰·외부)에서는 시연 도구가 그려지지 않는다
- 가게 금고 게이지는 기준선(3,000원)을 1/4 지점에 두고 기준의 4배 이상이면 가득 찬 것으로 그린다. 실제 값은 큰 숫자가 말한다
- QR 대기 테두리 맥박·남은 시간 막대·성공 체크 그리기·배분 막대 차오름만 움직인다. 스크롤 효과 없음
- `PayBlockDialog.tsx`·`payWatch.ts`·`payBlock.ts`·폴링·`lib/server`·`app/api`·`src/shared`·`src/anchor`·`public/art`는 고치지 않았다
- 이 작업대 DB(`data/demo.sqlite`)에서 관광객 1의 코스 선택을 켜고 주문 하나(30,000원, 끝 323000)를 만들었다. devnet 거래는 0건

## 확인 방법
```bash
cd src/web && bun run typecheck && bun run test && bun run build
# 기대: tsc 오류 없음, 테스트 38개 통과, 빌드 성공 (글꼴 url(/fonts/PretendardVariable.woff2) 유지)
bash src/web/scripts/run.sh dev   # 작업대 APP_PORT
# / (1440·390 스크롤), /tourist·/tourist/pay/<주문>(390), /merchant(1440), /creator(390)
```
- 스크린샷: `output/design/shots/` (커밋 안 함). 목록과 뜻은 `proc/spec/design/screens.md` §3·§4

---

## 후속: 로컬 루프·오류 문구 (2026-12-08, 지휘자 지시 task_cbe222fd2155, 오너 승인 "그렇게 진행해줘")

### 커밋
- `34eab9d` 브랜드 이름 「참여형 경제」 → 「로컬 루프」 (ADR은 지휘자가 main에 ADR-017로 남김, 이 브랜치에는 없음)
- `45f40cd` API 오류 응답이 HTML이면 본문 대신 연결 문구

### 바뀐 파일
- 브랜드: `src/web/public/brand/logo-wordmark.svg`·`logo-wordmark-dark.svg`·`logo-horizontal.svg`·`logo-horizontal-dark.svg` (워드마크를 「로컬 루프」로 다시 그림: 선 굵기 12, 둥근 끝, 글자 칸 100 × 100, 글자 사이 10, 낱말 사이 36. 가로 조합 viewBox 412 → 358), `logo-symbol*.svg`·`app-icon.svg` (이름표만), `src/web/src/components/Wordmark.tsx` (새: 같은 선을 글자색으로, 홈페이지 메뉴줄), `components/TopBar.tsx` (로고 93 × 26, alt·aria-label), `components/landing/Landing.tsx`·`landing.css` (메뉴줄 워드마크, 꼬리말 "로컬 루프는"), `app/layout.tsx`·`app/page.tsx` (메타 제목), `src/web/package.json` (설명), `proc/spec/design/brand.md` (이름·뜻, 토큰 이름 `로컬 루프 테스트`, 기호 `LOOP`·대안 `LLOOP`), `proc/spec/design/screens.md` (워드마크 부품 줄)
- 오류 문구: `src/web/src/lib/client/util.ts` (`toHttpError`·`SERVER_UNREACHABLE`·`UNREACHABLE_MESSAGE`·`isGatewayStatus`, fetch 실패 → status 0), `src/web/src/lib/client/chain.ts` (`isUnreachableMessage`, `describeFailure`가 로그·오류 번호 없는 HTML·게이트웨이·네트워크 오류를 연결 문구로), `src/web/src/app/merchant/MerchantView.tsx` (성과 칸 오류 줄 여백), `src/web/tests/api-error.test.ts` (새, 9개)

### 확인 결과
- `grep -rn "참여형 경제" src/web proc/spec/design` → 0줄 (`output/` 원본 시안은 그대로)
- `cd src/web && bun run typecheck && bun run test && bun run build` → 통과, 테스트 47개 (38 + 새 9)
- 브라우저에서 `fetch`를 바꿔 502 Cloudflare HTML을 돌려주게 하고 확인: 가게 화면은 성과 칸에 "서버에 잠시 연결할 수 없어요…" 한 줄, 숫자·표는 마지막 값 그대로. 관광객 결제 버튼은 팝업 "결제가 진행되지 않았습니다 / 연결 문구 / SERVER_UNREACHABLE"과 거절 줄 + 다시 시도. HTML 없음
- 영수증 유지(확인만, 코드 변경 없음): `usePolling`은 오류 때 마지막 data를 지우지 않는다. 가게 QR 패널의 첫 영수증 고정은 `payWatch`(poll.data가 있을 때만 반영) 그대로. PayView는 data가 있으면 오류 줄을 숨기고 paid 상태를 유지한다

### 스크린샷 (`output/design/shots/`, 커밋 안 함)
- 워드마크: `loop-landing-1440-top.png`(어두운 메뉴줄), `loop-landing-1440-light.png`(밝은 메뉴줄), `loop-merchant-1440.png`(시연 헤더), `loop-landing-390-top.png`, `loop-landing-390-light.png`, `loop-tourist-390.png`
- 오류 문구: `loop-err-merchant-502.png`, `loop-err-pay-502.png`

### 못 한 것·결정할 것
- 토큰 아이콘(`token-icon.svg`·PNG)의 가운데 글자 「참」은 옛 이름에서 왔다. 지시대로 그대로 두었다. 토큰 메타데이터를 붙이기 전에 새 글자로 다시 그릴지 정해야 한다 (brand.md §8)
- `src/web`·`proc/spec/design` 밖(다른 명세·발표 자료·README 등)의 「참여형 경제」는 이 작업 범위 밖이라 손대지 않았다
- 연결 오류 팝업은 `payBlock.ts`의 기본 문구("결제가 진행되지 않았습니다")를 쓴다. `POST /api/pay`가 닿지 못한 경우엔 맞는 말이다. `payBlock.ts`의 `PAY_BLOCK_COPY`는 서버 오류 코드 전용 타입이라 새 코드를 넣지 않았다
- 이 작업대 DB에 2,000원 주문 하나(끝 748000)를 더 만들었다 (결제 요청은 브라우저에서 가짜 502로 막아 서명·전송 없음). devnet 거래 0건

---

## 4c 검수 수정 (2026-12-08, 지휘자 지시 task_166aac1e105c, Codex REJECT 🔴 2건)

검수 원문: `git show Trymind0419/codex-review-claude-brand:proc/state/handoffs/2026-12-08_codex_review-claude-brand.md`

### 커밋
- `07575a9` 늦게 확정된 결제 귀속, RPC·데모 서명 연결 실패 구분 (+ 🟡 로고 높이, 명세)

### 🔴1 늦게 확정된 결제를 "반영되지 않았어요"로 표시
- 원인: 3c(`190a27f`)에서 더한 "결제 완료 / 기존 영수증" 구분이 `lastReject`가 있으면 무조건 기존 영수증으로 봤다. 확인 60초가 지나면 `lastReject = "거래가 확정되지 않았습니다"`를 넣었기 때문에, 그 뒤 같은 서명의 `paid`가 와도 `paid-other`였다. 반대로 서명을 보낸 적이 없으면 지갑만 같아도 `paid-mine`이었다. **main에는 이 구분이 없다** (paid면 언제나 "결제 완료"). 이번 브랜치에서 생긴 결함이다
- 고친 것:
  - `src/web/src/lib/client/payOutcome.ts` (새) `isMyReceipt(receipt, sent)`: 영수증 서명이 이 화면이 보낸 거래 서명 중 하나면 결제 완료(시간 초과·뒤이은 거절보다 우선). 서명이 `null`이면 실제로 보낸 기록이 있는 같은 지갑만 임시로, 서명이 채워지면 다시 대조. 보낸 적이 없으면 기존 영수증
  - `PayView.tsx`: 보낸 거래 기록(`sent`)을 둔다. 전송이 성공하면 그 서명을, 연결 실패로 결과를 모르면 보내기 전에 서명된 거래에서 읽은 서명(`chain.ts` `txSignature`)을 기록한다. 60초 초과는 `rejected`가 아니라 새 상태 `unconfirmed`("아직 확정 소식이 없어요", `data-testid="unconfirmed"`, 다시 시도 버튼 `pay-retry-btn`)
  - 명세: `proc/spec/api/solana_pay.md` §6 화면 상태·3번 흐름(60초 → `unconfirmed`, 귀속 규칙), `proc/spec/design/screens.md` §3 ③′·③″
- 이 결정은 solana_pay §6의 "60초 뒤 rejected (옛 거래가 뒤늦게 체결될 수 없다)"를 바꾼다. 지휘자 지시로 바꿨고, ADR은 이 브랜치에서 만들지 않았다 (필요하면 지휘자가 ADR-016 보완으로 남긴다)

### 🔴2 RPC 연결 실패가 HTML 원문·"프로그램 거절"로 보임
- 원인: `simulateUnsigned`가 RPC 오류를 변환 없이 던져 거절 확인 칸에 `502 : <!doctype html>…`이 그대로 찍혔다. `sendSigned`의 연결 실패는 `describeFailure`가 문구만 바꾸고 `kind: "other"`로 두어 팝업이 "프로그램이 이 거래를 거절했습니다"(`TX_OTHER`)였다. 데모 서명 API 오류는 서명 단계 catch가 `"서명 실패: …"` 배너로만 처리했다. **main에도 있던 동작**이다 (main은 HTML이 팝업 사실 칸에까지 들어갔다)
- 고친 것:
  - `src/web/src/lib/client/chain.ts`: `TxFailure.kind`에 `"unreachable"`. `describeFailure` 맨 앞에서 오류 번호·로그 없이 HTTP 429·5xx·게이트웨이 HTML·fetch 끊김이면 `unreachable` + 연결 문구(원문 버림). `simulateUnsigned`도 `failureFromError`를 거친다
  - `src/web/src/lib/payBlock.ts`: `unreachableCopy(viewer)` — "서버에 잠시 연결할 수 없습니다 / 결제 서버나 devnet 중계가 응답하지 않았습니다. 프로그램이 거절한 것은 아닙니다 / SERVER_UNREACHABLE". `txFailureCopy`(kind unreachable)와 `payBlockCopy`(code `SERVER_UNREACHABLE`)가 같이 쓴다. 그래서 `POST /api/pay`·데모 서명·RPC 전송의 연결 실패가 같은 팝업이다. `PAY_BLOCK_COPY`(서버 코드 전용 타입)는 그대로
  - `PayView.tsx`: 서명 단계의 `HttpError`(데모 서명 API)는 `payBlockCopy`로 팝업. 거절 확인 결과가 `unreachable`이면 "프로그램이 거절함:"을 붙이지 않는다
  - 명세: `solana_pay.md` §6 4번 오류 표에 연결 실패 줄, `screens.md` §2 결제 막힘 팝업 줄

### 🟡 같이 한 것
- `src/web/src/app/globals.css` 모바일 가로 로고 22px → 24px (`brand.md` §2.2 최소 높이에 맞춤). 390폭에서 잘림 없음 (아래 스크린샷)
- `proc/spec/design/screens.md` §2 시연 도구: 데모 서명 선택은 `demo_sign`이 켜진 환경만, 관광객 화면의 "주문 번호로 결제 화면 열기"는 외부 환경에도 보여 그때는 주문 번호 입력만 있다, 담을 것이 없으면 그리지 않는다

### 🟡 이번에 하지 않은 것 (남은 일)
- 홈페이지 휴대폰 예시(`Landing.tsx:476`)를 실제 화면 부품으로 바꾸기 (지금은 영수증 배분 막대만 `SplitBar` 공유)
- `/api/config`의 `INTERNAL` 메시지에 `.keys/` 경로가 들어가는 문제 (`lib/server/ctx.ts`·`http.ts`, 범위 밖). 같은 계열로, 이 작업대에서는 데모 서명이 `INTERNAL "tourist_1 키 파일이 배치 파일 주소와 다르다"`를 돌려주고 그 문구가 결제 팝업 사실 칸에 그대로 나온다 (서버 문구라 그대로 두었다)
- `public/fonts/Pretendard-LICENSE.txt:22` 줄 끝 공백 (원문 보존)

### 확인 결과
- `cd src/web && bun run typecheck && bun run test && bun run build` → 타입 통과, **테스트 61개 통과** (47 + 새 14: `tests/pay-outcome.test.ts`), 빌드 성공
- 새 테스트: 같은 서명의 늦은 성공(재시도 뒤 포함), 보낸 기록 없는 기존 영수증, 서명 null의 임시 판단과 재대조, `txSignature`가 web3.js base58과 같음, RPC HTML 502의 시뮬레이션·전송(→ `unreachable`, 팝업 `SERVER_UNREACHABLE`, '프로그램이 거절' 아님, `<` 없음), 중계 502 JSON·429·fetch 끊김, 데모 서명 HTML 502 → 같은 연결 팝업. 회귀: 시뮬레이션 6002 → 예산 부족(팝업 없음), 전송 preflight 6001 → 만료, 6000~6009 번호 표시, 지갑 직접 취소 → 팝업 없음, `REWARD_UNAVAILABLE` 문구
- 브라우저 재현 (390 × 844): 페이지 안에서 `fetch`를 바꾸면 web3.js가 처음 붙잡은 `fetch`를 계속 써서 RPC를 막을 수 없었다. 그래서 scratchpad의 로컬 프록시(127.0.0.1:9112 → 9110, HMR 웹소켓 통과)가 응답을 합성했다. 이 작업대의 데모 키가 배치 파일과 달라 실제 데모 서명이 안 되므로 `POST /api/pay`·데모 서명도 버리는 키로 합성했다. **`sendTransaction`은 어떤 경우에도 devnet으로 보내지 않았다 (devnet 거래 0건)**
  - 늦은 확정: 전송 → "솔라나에서 확인 중" → 60초 뒤 `unconfirmed` → 75초에 같은 서명의 `paid` → `paid-mine` "결제 완료" + 탐색기 링크
  - 보낸 적 없는 주문 다시 열기(같은 지갑의 기존 `paid`) → `paid-other` "이 화면에서 보낸 결제가 아니에요"
  - `/api/rpc` HTML 502로 전송 → 팝업 "서버에 잠시 연결할 수 없습니다 / SERVER_UNREACHABLE", 거절 줄은 연결 문구. 화면 글에 `FAKE_GATEWAY`·`doctype`·"프로그램이 이 거래를 거절" 없음
  - 같은 상태에서 "결제 시도 (거절 확인용)" (`demo_skip_precheck`를 프록시가 켬) → 결과 칸 연결 문구만, "프로그램이 거절함" 없음
  - `/api/demo/sign` HTML 502 → 같은 연결 팝업, "서명 실패" 배너 없음
- 이 작업대 DB에 주문 5개를 더 만들었다 (13,000원 끝 321000·096000, 3,000원 끝 588000·839000·607000). 프록시를 쓰기 전 확인용으로 실제 `POST /api/pay` 5번(1번은 토큰 부족 거절, 4번은 거래 발급만 — 서명·전송 없음)과 데모 서명 2번(키 불일치로 실패)이 이 작업대 9110 서버에 기록됐다

### 스크린샷 (`output/design/shots/`, 커밋 안 함)
- `fix-late-paid-0-submitted.png` → `fix-late-paid-1-unconfirmed.png` → `fix-late-paid-2-mine.png` (🔴1 늦은 확정)
- `fix-reopen-other.png` (🔴1 보낸 적 없는 주문 다시 열기)
- `fix-rpc502-send.png`, `fix-rpc502-probe.png`, `fix-demosign502.png` (🔴2)

### 다음
- Codex 재검수 (`07575a9` 포함 브랜치 전체)

---

## 4c 재검수 수정 (2026-12-08, 지휘자 지시 task_fa7991db3d9b, Codex 재검수 REJECT 🔴 2건)

재검수 원문: `git show Trymind0419/codex-review-claude-brand:proc/state/handoffs/2026-12-08_codex_review-claude-brand.md`의 "재검수 (07575a9)" 절 (커밋 `b3897b3`). 기준: main 작업 폴더의 ADR-018 (#2 완료 귀속, #3 연결 실패 분류).

### 커밋
- `f173b89` 확인된 완료 우선, 시뮬레이션·429·5xx 연결 팝업 (+ 🟡 다시 결제 버튼, 명세)

### 🔴1 확인된 완료를 뒤이은 오류 팝업이 가리거나 되돌림
- 원인: `PayView`가 조회 결과(`useEffect`)와 결제 시도 결과(`setPhase`·`setBlock`)를 따로 바꿨다. 결제가 확인된 뒤 도착한 두 번째 거래의 거절이 `rejected`·팝업을 다시 세웠고(다음 조회까지 되돌아감), 확인돼도 열린 팝업을 닫는 규칙이 없었다
- 고친 것:
  - `src/web/src/lib/client/payScreen.ts` (새): 화면 상태·안내·팝업·막힌 이유·서명한 거래·조회 결과를 바꾸는 reducer. `PayView`는 `useReducer`로 쓰고, 비동기 처리 중에는 같은 reducer로 계산한 `screenRef`를 읽는다
    - 주문이 확인되면(paid + 영수증) `paid`로 가고, 그 뒤 `start`·`phase`·`fail`·팝업 열기는 받지 않는다. `fail`은 막힌 이유(`lastReject`)만 남긴다 (기존 영수증 문구용)
    - 전환 뒤 확인된 영수증이 이 화면이 서명한 거래면 열린 팝업을 닫는다
  - `src/web/src/lib/client/payOutcome.ts`: 서명은 **보내기 전에** 기록한다(`signed`). 전송이 확실히 거절되면 `rejected` 표시(`markRejected`)를 해서 서명 null 영수증의 임시 판단에서만 뺀다. `keepConfirmed`: 확인 뒤 온 `pending`·영수증 없는 응답은 앞의 영수증을 유지하고, 서명이 채워진 새 영수증은 받는다
  - 다른 결제로 끝난 주문(`paid-other`): 확인 전에 받은 거절 팝업은 지금처럼 남는다(기존 영수증 설명). 확인 뒤의 늦은 거절은 팝업 없이 이유만 남긴다
- 도착 순서 테스트 (`tests/pay-screen.test.ts`): ① 두 번째 거절(전송 already in use, POST의 ORDER_ALREADY_PAID 둘 다) → 첫 거래 확인 ② 첫 거래 확인 → 두 번째 거절(늦은 `submitted` 전환 포함, 확인 뒤 상태가 `paid`에서 한 번도 바뀌지 않음) ③ 전송 HTML 502 → 확인 ③′ 영수증이 전송 응답보다 먼저 → 늦은 연결 실패

### 🔴2 시뮬레이션·데모 서명 일부 연결 실패가 공통 연결 팝업을 따르지 않음
- 원인: 거절 확인(`probe`)은 연결 실패를 결과 칸에만 썼다. `api()`의 `toHttpError`는 게이트웨이 상태(502·503·504·520~530)만 연결 실패로 보고, JSON이 아닌 429·500은 `HTTP_429`·`HTTP_500`과 기본 팝업 "결제가 진행되지 않았습니다"가 됐다
- 고친 것:
  - `PayView.tsx` `probe`: `unreachable` TxFailure와 `SERVER_UNREACHABLE` HttpError는 결과 칸 연결 문구 + 공통 연결 팝업. 결제가 이미 확인된 주문이면 팝업은 열지 않는다(reducer)
  - `src/web/src/lib/client/util.ts` `toHttpError`: 메시지 있는 JSON 오류는 그대로. 메시지가 없고 (게이트웨이 상태이거나, 오류 코드 없는 429·5xx)면 `SERVER_UNREACHABLE`. 그 밖(JSON이 아닌 404 등 4xx, 코드만 있는 JSON)은 지금처럼 `HTTP_<상태>`·그 코드 + "요청을 처리하지 못했어요 (HTTP <상태>)"
  - 4c 1차 표의 "HTML 404·500 → `HTTP_404`·`HTTP_500`"은 바뀌었다: **HTML 500 → `SERVER_UNREACHABLE`**, HTML 404 → `HTTP_404` 그대로. `tests/api-error.test.ts`와 `solana_pay.md` §6 4번 표를 함께 고쳤다
- 테스트: 시뮬레이션 RPC HTML 429·500·502 → `unreachable` + 연결 팝업 코드, 데모 서명 HTML 429·500·503 → `SERVER_UNREACHABLE`·같은 팝업(원문 없음), 서버 JSON 500(`INTERNAL`)은 그대로

### 🟡 같이 한 것
- `unconfirmed`의 다시 결제 버튼: `canPayAgain(order, now)` — 마지막 응답이 `pending`이어도 화면이 계산한 남은 시간이 0이면 숨긴다. 조회는 계속한다 (단위 테스트, 브라우저 시계 조작은 하지 않았다)

### 명세
- `proc/spec/api/solana_pay.md` §6: 3번 흐름에 "확인된 완료는 되돌아가지 않는다"(팝업 닫기, 늦은 실패, keepConfirmed, 다시 결제 버튼), 4번 표의 연결 실패 줄에 시뮬레이션 팝업과 `api()` 분류 규칙
- `proc/spec/design/screens.md`: ③″에 팝업 닫기·늦은 실패, 결제 막힘 팝업 줄에 JSON이 아닌 429·5xx와 시뮬레이션

### 확인 결과
- `cd src/web && bun run typecheck && bun run test && bun run build` → 타입 통과, **테스트 76개 통과** (61 + 새 15: `pay-screen` 12, `pay-outcome` 2, `api-error` 1), 빌드 성공. `git diff --check` 통과
- 브라우저 재현 (390 × 844, scratchpad 로컬 프록시 127.0.0.1:9112 → 9110. 결제 거래·데모 서명·RPC 응답 합성, **`sendTransaction`은 devnet으로 보내지 않음, devnet 거래 0건**):
  - ① 첫 거래 → 60초 `unconfirmed` → 다시 시도 → 두 번째 거래 `already in use` → 팝업 `ORDER_ALREADY_PAID` → 첫 거래 서명의 `paid` → 팝업이 닫히고 `paid-mine`
  - ② 첫 거래 → `unconfirmed` → 다시 시도(두 번째 거절을 4초 늦게 돌려줌) → 그사이 첫 거래 `paid` → 화면 기록 `["", "paid-mine"]`: `rejected`·팝업 없음, 4초 뒤 늦은 거절에도 그대로
  - ③ 전송 HTML 502 → 연결 팝업 `SERVER_UNREACHABLE` → 같은 서명의 `paid` → 팝업이 닫히고 `paid-mine`
  - 거절 확인 시뮬레이션 HTML 502·429·500 → 결과 칸 연결 문구 + 연결 팝업. 데모 서명 HTML 429·500 → 같은 연결 팝업. 화면 글에 `FAKE_GATEWAY`·`doctype`·`<html` 없음
- 관찰: ①·③에서 화면 기록에 `paid-mine+popup`이 한 번 지나간다. 상태는 같은 렌더에서 팝업을 지우지만(내용이 사라짐), 공용 `PayBlockDialog.tsx`가 `<dialog>`를 `useEffect`에서 닫기 때문에 빈 dialog 요소가 렌더 직후 잠깐 open으로 남는다. 공용 부품이라 고치지 않았다 (필요하면 그 effect를 `useLayoutEffect`로)
- 이 작업대 DB에 3,000원 주문 3개를 더 만들었다 (끝 028000·727000·390000)

### 스크린샷 (`output/design/shots/`, 커밋 안 함)
- ①: `fix2-order1-a-retry-rejected.png` → `fix2-order1-b-mine.png`
- ②: `fix2-order2-a-mine-before-late-reject.png` → `fix2-order2-b-after-late-reject.png`
- ③: `fix2-send502-a-popup.png` → `fix2-send502-b-mine.png`
- 시뮬레이션: `fix2-sim502-popup.png`, `fix2-sim429-popup.png`, `fix2-sim500-popup.png`. 데모 서명: `fix2-sign429-popup.png`, `fix2-sign500-popup.png`

### 남은 일 (변동 없음)
- 홈페이지 휴대폰 예시를 실제 화면 부품으로, `lib/server` `INTERNAL` 메시지의 키 경로·키 불일치 문구, Pretendard 라이선스 줄 끝 공백
- 다음: Codex 재검수 (`f173b89` 포함)
