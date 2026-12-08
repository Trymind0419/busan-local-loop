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
