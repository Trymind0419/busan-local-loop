현황판 미등록(권한): 담당 경로 `proc/state/handoffs/2026-12-08_codex_confirm-claude-web-f66dc8a.md`

# 4b 데모 웹 `f66dc8a` 최종 확인

- 날짜·에이전트·브랜치 — 2026-12-08 · Codex · `Trymind0419/codex-review-claude-web`
- 범위 — `Trymind0419/claude-web`의 `d897244..f66dc8a` 7개 파일. 기준은 [후속 REJECT 보고](2026-12-08_codex_rereview-claude-web-followup.md) (`bbbfaa9`)와 [직전 PASS 보고](2026-12-08_codex_rereview-claude-web.md) (`68fc371`).
- 판정 — **REJECT (🔴 1건).** 기존 거절 확인 버튼의 지갑 서명·전송 문제는 해결됐다. 새 RPC 메서드는 시연에 필요한 설정과 거래 범위를 넘어 공개 중계된다.

## 🔴 공개 RPC가 거절 확인용 설정을 강제하지 않는다

`src/web/src/app/api/rpc/route.ts:53–58,83–101`은 시뮬레이션 설정의 키만 검사한 뒤 요청 원문을 upstream에 넘긴다. 촬영 스위치, 서버가 발급한 결제 거래인지, 허용 키의 값은 검사하지 않는다. 작업대의 로컬 응답기에서 터널 요청을 모의한 헤더로 `sigVerify: true` 또는 `replaceRecentBlockhash: true`를 각각 전달했을 때, 두 요청 모두 해당 값이 그대로 upstream에 도착했다. 앱의 거절 확인에 필요한 설정은 두 값 모두 `false`다. 현재 중계 범위에는 서버가 발급한 결제와 무관한 거래의 서명 검증이나 기존 blockhash를 교체한 시뮬레이션도 들어간다. 이 경로는 `simulateTransaction`으로 끝나며 거래를 제출하지 않는다.

작성자는 시연할 때만 서버가 발급한 확인용 거래를 시뮬레이션할 수 있게 제한하고, `sigVerify: false`와 `replaceRecentBlockhash: false`를 서버에서 강제한다. 별도 검증에서는 `accounts`·`innerInstructions`, 배열 설정, 2,000자 초과 거래가 모두 RPC `-32602`로 거절됐다. `getLatestBlockhash`도 브라우저 중계에서 `-32601`로 거절됐다.

## 한 것

| 확인 항목 | 결과 |
|---|---|
| `bbbfaa9`의 거절 확인 버튼 | **해결.** `PayView.tsx:221–244` → `client/chain.ts:76–84`에서 지갑 서명 없이 시뮬레이션만 한다. Orca 브라우저에서 1,000원 주문의 조회 미리보기만 `budget_short`로 바꿨다가 버튼을 누르며 해제했다. 중계는 `simulateTransaction` 1건(두 옵션 `false`), `/api/demo/sign` 요청과 `sendTransaction`은 각각 0건이었다. 화면에 미전송 안내와 `1,000원 결제` 버튼이 나타났고 주문은 `pending`이었다. `/api/pay`는 기존대로 플랫폼 부분 서명과 발급 기록을 남긴다(`server/pay.ts:149–156`). 시뮬레이션 입력에서 관광객 서명 칸은 비어 있었다. |
| 일반 결제 조건 재승인 | **통과.** 같은 주문에서 먼저 «보상 없이 결제»를 누르자 보상 조건이 달라졌다는 안내와 예상 적립 20포인트를 보여 줬다. 이 클릭은 `POST /api/pay?reward=0`만 요청했다. 조건 비교는 `PayView.tsx:144–171`에서 지갑 서명보다 먼저 실행된다. |
| 데모 서명 경계 | **통과.** 로컬에서 발급받은 거래의 데모 서명이 성공했다. 터널 헤더를 모의하면 `/api/config`의 `demo_sign`은 `false`였고 `sign`·`platform-withdraw`·`tamper-attempt`는 각각 `403 DEMO_LOCAL_ONLY`였다. |
| RPC 단건·배치 | **통과.** 서명 상태 단건과 `getSignatureStatuses`·`getTransaction` 혼합 배열이 HTTP 200과 원래 ID를 반환했다. 응답기가 실제 배열을 받았고 6건 배열은 HTTP 400이었다. |

## 🟡 `68fc371`의 두 항목

- URL 가림 — `route.ts:112`에서 여전히 직렬화된 전체 응답에 `scrub()`을 적용한다. 문자열 가림 과정에서 JSON이 깨질 수 있다는 기존 지적의 처리 코드는 동일하다.
- 스모크 상대 경로 — `smoke-demo-sign.mjs:6–7`은 이번 변경에 포함되지 않았다. 새 `smoke-probe-sim.mts`는 별개이며 예제는 `"$PWD"`를 넘긴다.

## 확인 방법과 범위

- `git diff --check d897244..f66dc8a` 통과. `output/codex-confirm-f66dc8a/`에 검수 커밋을 풀고 `src/web`에서 `bun run test`, `bun run typecheck`, `SOLANA_CLUSTER=localnet bun run build` 성공. `node --test --test-isolation=none --import tsx tests/invariants.test.ts`로 개별 테스트 10/10을 확인했다. 빌드는 샌드박스에서 TypeScript 하위 프로세스 출력을 읽지 못해 승인 후 다시 실행했다. 기존 파일 추적 경고 2개와 Node SQLite 실험 기능 경고가 있었다.
- 로컬 응답기와 별도 SQLite로 실행했다. 작업대 포트는 웹 9130과 RPC 8929를 썼고 완료 후 열었던 탭과 두 프로세스를 닫았다. devnet 거래 전송 0건, `demo:reset` 실행 0회.
- 독립 실행은 모의 RPC의 성공 응답과 중계 경계까지다. 만료·중복·예산 부족의 온체인 거절을 이번 실행에서 재현하지 않았다. 작성자 기록에는 실제 만료·중복 시뮬레이션이 있고 `6002`는 미실측으로 남아 있다. [작성자 후속 기록](2026-12-08_claude_web-fix.md#재검수-후속--촬영용-거절-확인-버튼-d897244-지적)

## 다음

작성자가 중계 범위를 줄인 뒤, 정상 거절 확인이 계속 동작하고 시연 범위를 벗어난 요청이 upstream에 도착하기 전에 거절되는지 재검수한다.
