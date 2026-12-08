3f단계: 결제가 막히면 이유를 팝업으로 (Claude, claude-web 작업대)

## 왜
오너가 휴대폰 카메라 → Phantom으로 가게 QR을 찍었는데 "아무 반응이 없다"가 두 번 났다 (2026-12-08). 원인은 둘 다 서버가 알고 있었다:
1. QR 안의 주소가 `solana:http://127.0.0.1:9100/...` (터널 없이 켠 서버) → 휴대폰이 접속 못 함
2. 30,000원 주문인데 오너 지갑 잔액 13,000 → `POST /api/pay/{id}` 가 `409 INSUFFICIENT_TOKEN`
Phantom은 서버 4xx의 `message`를 보여 주지 않는다 (3b 실기기 점검). 그래서 **QR을 띄운 가게 PC 화면이 대신 이유를 팝업으로 알려야** 한다. 촬영 중 실수도 바로 보인다.

## 시작 전에
1. `git merge main` (리허설·디자인 지시서·현황이 main에 있다)
2. 읽을 것: `proc/state/CURRENT_STATE.md`(촬영 주의, "휴대폰으로 QR을 찍으려면 터널이 먼저다"), `proc/spec/decisions/ADR-014`·`ADR-015`, `src/web/src/lib/server/pay.ts`·`orders.ts`·`http.ts`(오류 코드 목록), `src/web/src/app/merchant/MerchantView.tsx`(QR 패널), `src/web/src/app/tourist/pay/[orderId]/`
3. 현황판: `AGENT_NAME=claude bash scripts/board.sh claim "결제 막힘 팝업" src/web/src/lib/server src/web/src/app/api src/web/src/app/merchant src/web/src/app/tourist/pay src/web/src/components/PayBlockDialog.tsx src/web/src/components/pay-block.css src/web/tests proc/spec/decisions proc/spec/api`
   - `globals.css`·`app/page.tsx`·`components/landing/`는 디자인 작업(3c)이 쓴다. 손대지 않는다. 팝업 스타일은 `components/pay-block.css`(또는 CSS 모듈)에 따로 둔다

## 만들 것
1. **ADR 먼저** (`ADR-016`, 계약 추가): 주문별 "마지막 결제 시도"를 서버가 기록하고 `GET /api/orders/{id}`에 `last_attempt`로 내보낸다. 필드 예: `{ kind: "rejected"|"issued", code, message, details, at, account(앞 4자…뒤 4자) }`. 응답 형태는 **추가만** (기존 필드는 그대로). `proc/spec/api/`의 해당 문서도 고친다
2. **서버**: `POST /api/pay/{id}`에서
   - 거절(ApiError)될 때 → `rejected` + 코드·메시지·details 기록
   - 거래를 발급(200)할 때 → `issued` 기록 ("손님 휴대폰에 결제 내용이 떴다")
   - SQLite에 기록 (기존 `orders` 표에 열 추가 또는 작은 표). 시연 데이터 다시 시드 때 함께 비워진다
3. **가게 QR 패널 팝업** (`MerchantView`): 주문 폴링에서 `last_attempt`가 새로 바뀌면
   - `rejected` → **팝업(모달)**: 무엇이 막혔는지 한 줄 + 숫자 + 어떻게 하면 되는지. 같은 시도로 두 번 뜨지 않게 (`at`으로 구분). 닫기·Esc, 포커스 이동, `role="dialog"`
   - `issued` → 팝업이 아니라 QR 아래 상태 한 줄: "손님 휴대폰에 결제 내용이 떴어요. 승인을 기다리는 중"
   - `issued` 뒤 60초가 지나도 온체인 기록이 없으면 → 팝업: "휴대폰에서 승인했는지, Phantom이 Devnet(Testnet Mode)인지, 지갑에 수수료용 SOL이 있는지 확인"
   - QR을 만들었는데 `solana_pay_url`이 `https://`가 아니면 → 팝업: "이 QR은 휴대폰에서 열 수 없습니다. 터널을 켜고 `PUBLIC_BASE_URL`로 웹을 다시 켜세요" (지금 작은 배너를 팝업으로)
4. **관광객 웹 결제 화면**도 결제를 막는 오류는 같은 팝업 부품으로 (지금 줄 글자로만 나오는 것)
5. 오류 코드별 문구 (`http.ts`의 코드 전부를 덮는다. 아래는 최소, 실제 `details`에 맞춰 숫자를 넣는다):
   | 코드 | 팝업 문구 방향 |
   |---|---|
   | `INSUFFICIENT_TOKEN` | 손님 지갑의 결제 토큰이 모자랍니다 (잔액 13,000 < 결제 30,000). 금액을 줄이거나 지갑을 채워 주세요 |
   | `INSUFFICIENT_SOL` | 손님 지갑에 수수료용 devnet SOL이 모자랍니다 |
   | `NO_TOKEN_ACCOUNT` | 손님 지갑에 결제 토큰 계좌가 없습니다 |
   | `ORDER_EXPIRED` | 주문이 만료됐습니다. 새 QR을 만들어 주세요 |
   | `ORDER_ALREADY_PAID` | 이미 결제된 주문입니다 (영수증 보기) |
   | `SELF_PAYMENT` | 가게 지갑으로는 자기 가게에 결제할 수 없습니다 |
   | `REWARD_UNAVAILABLE` | 가게 금고 광고비가 모자라 보상이 없습니다. 보상 없이 결제할 수 있습니다 (지금 동작 그대로 안내) |
   | `WALLET_MISMATCH`, `*_NOT_FOUND` | 무엇이 어긋났는지와 시연 준비 상태 확인 안내 |
   | `RPC_ERROR`, `INTERNAL`, `INVALID_REQUEST` | 네트워크·서버 문제. 잠시 뒤 다시 |
   문구는 쉬운 말, 사과하지 않는다, 무엇을 하면 되는지 끝에. 화면 표시 금액은 기존 표기 규칙
6. 테스트: 시도 기록·`last_attempt` 내보내기 서버 테스트(거절·발급·덮어쓰기), 코드→문구 매핑이 `http.ts` 코드를 빠짐없이 덮는지 검사. `cd src/web && bun run typecheck && bun run test && bun run build`
7. 확인: 로컬 웹에서 데모 서명으로 거절 시나리오(잔액 부족은 금액을 크게, 만료는 3초 주문)를 만들어 팝업 스크린샷을 `output/design/shots/payblock-*.png`에 남긴다 (커밋 안 함). **devnet 리셋 금지**, 메인 폴더 9100 서버·터널은 지휘자가 쓰고 있으니 건드리지 않는다 (작업대 `APP_PORT` 사용)

## 지킬 것
- 결제 거래 내용·서명 흐름·검증 규칙은 바꾸지 않는다 (기록과 표시만 추가)
- 기록에 비밀 값을 넣지 않는다 (지갑 주소는 줄여서). `.env` 키 출력·커밋 금지
- 권한 창을 줄이려면 `$(...)`·heredoc·`cd <경로> && git`을 쓰지 않는다
- 서두른다: 디자인 작업(3c)이 시연 화면을 다시 그리기 전에 병합돼야 한다. 2시간 안을 목표로, 넘기면 status로 알린다

## 끝낼 때
1. 커밋 → `/session-handoff`로 `proc/state/handoffs/2026-12-08_claude_payblock.md` (바뀐 계약, 팝업 목록, 스크린샷 경로, 못 한 것)
2. `bash scripts/board.sh release`
3. worker_done 보고: 브랜치, 커밋, 테스트 결과. 다음은 Codex 검수 → 병합 → 디자인 작업자가 `git merge main` 후 팝업을 새 디자인으로 다듬는다
