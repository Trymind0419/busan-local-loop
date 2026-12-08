현황판 미등록(권한): 담당 경로 `proc/state/handoffs/2026-12-08_codex_review-claude-brand.md`. 공용 `.git` 폴더 쓰기 제한으로 `board.sh claim`이 종료코드 3을 반환했다.

# 3c 디자인·로컬 루프·API 오류 문구 교차 검수 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · Codex · `Trymind0419/codex-review-claude-brand`
- 단계: 4단계 독립 검수
- 검수 대상: `Trymind0419/claude-brand` `dada1ee`. 비교 기준 `main` `c33ab15`, 공통 조상 `35cc8a2`. 대상 변경 7커밋, 43개 파일, +3,298/−810.

## 🔴 치명적 결함 (꼭 고칠 것)

1. **확인 시간이 지난 결제가 뒤늦게 성공하면 해당 거래를 결제 미반영으로 표시한다.** `src/web/src/app/tourist/pay/[orderId]/PayView.tsx:203`, `:220`, `:288`, `:466`. 로컬 브라우저에서 전송 응답의 서명을 받은 뒤 조회를 `pending`으로 유지하고 확인 제한 시간을 넘겼다. 이후 **동일 서명**의 `paid` 영수증과 거래 링크를 돌려줬지만, 화면은 `paid-other`에서 “이번 결제는 반영되지 않았어요”라고 했다. 반대로 이 화면에서 전송한 기록 없이 같은 지갑의 기존 영수증을 처음 열면 `paid-mine`으로 표시했다. 3c 지시와 `screens.md` §3의 현재 거래·기존 영수증 구분이 어긋난다. **수정 방법**: 확인된 영수증 서명과 해당 결제 시도의 전송 서명이 같으면 성공을 우선한다. 시간 초과는 결과를 모르는 상태로 유지한다. 서명이 비어 있을 때의 지갑 비교는 이 화면이 제출한 기록이 있는 경우에만 임시로 쓰고, 이후 서명이 채워지면 대조한다. 동일 서명의 늦은 성공과 같은 지갑의 기존 주문 재접속을 모두 재검증한다.
2. **RPC 연결 실패가 시뮬레이션에선 HTML 원문으로, 결제 전송에선 프로그램 거절로 표시된다.** `src/web/src/lib/client/chain.ts:75`, `:89`, `:107`, `src/web/src/app/tourist/pay/[orderId]/PayView.tsx:191`, `:274`, `src/web/src/lib/payBlock.ts:229`. 브라우저에서 `/api/rpc`를 HTML 502로 응답하게 했다. “결제 시도 (거절 확인용)”은 화면에 `502 : <!doctype html>…FAKE_GATEWAY_BODY…`를 그대로 썼다. 일반 결제 전송은 사실 칸에 연결 오류를 표시했지만 팝업 제목은 “프로그램이 이 거래를 거절했습니다”, 코드는 `TX_OTHER`였다. `/api/demo/sign`에서 같은 502를 돌려주면 연결 문구가 서명 실패 배너에 나오고 팝업은 열리지 않았다. **수정 방법**: RPC 전송과 시뮬레이션에서 연결 오류를 체인 거절과 구분하는 결과로 공통 변환하고, 화면에서 연결 문구만 표시한다. 데모 서명 API의 연결 오류도 같은 팝업 문구로 처리한다. 실제 프로그램 오류 번호, 보상 없이 재승인하는 흐름, 지갑에서 직접 취소한 경우의 동작은 각각 회귀 검증한다.

## 🟡 개선 권장

- `src/web/src/app/globals.css:455`의 모바일 가로 로고는 높이 22px이다. 390폭에서 원래 비율을 유지했고 잘림은 없었다. 디자인 문서 `proc/spec/design/brand.md` §2.2에는 가로 조합 최소 24px로 적혀 있어 두 값을 맞출 수 있다.
- `src/web/src/components/landing/Landing.tsx:476`의 소개 홈페이지 휴대폰 예시는 ③ 코스 선택·결제를 별도 고정 마크업으로 그린다. 3c 지시서는 실제 화면 부품을 고정 데이터로 렌더하라고 했다. 영수증의 배분 막대는 실제 `SplitBar`를 공유한다. 시연 화면을 계속 바꿀 때 예시가 어긋나지 않도록 공통 표시 부품을 함께 쓰는 편이 좋다.
- `src/web/src/components/WalletBar.tsx:57`에서 외부 환경의 관광객 화면도 주문 번호 입력만 있는 “시연 도구”를 표시한다. 데모 서명 선택은 숨겨진다. 주문 번호로 여는 기능은 기존에도 공개됐으므로 `proc/spec/design/screens.md` §2의 표시 조건을 현재 동작에 맞춰 적으면 된다.
- 키 파일을 두지 않은 검수 환경에서 기존 `/api/config`의 `INTERNAL` JSON `message`에 `.keys/` 파일 경로가 포함됐다. `src/web/src/lib/server/ctx.ts:88`의 파일 읽기 실패를 `src/web/src/lib/server/http.ts:75`가 기록·응답하는 기존 경로이고 키 값은 확인되지 않았다. 서버 오류 정리 작업에서 파일 접근 실패에 고정 문구를 쓰는 방법이 있다.
- `git diff --check`에서 `src/web/public/fonts/Pretendard-LICENSE.txt:22`의 줄 끝 공백 한 건이 확인됐다. 라이선스 본문은 보존한다.

## 🟢 최종 판정

**REJECT (수정 필요), 🔴 2건.** 늦게 확정된 결제의 귀속 표시와 연결 오류의 노출·분류를 고친 뒤 재검수한다.

## 한 것

- 지정된 인수인계·3c 지시서·ADR-015~017·API와 디자인 명세를 읽고 `git diff main...Trymind0419/claude-brand`를 대조했다. `lib/server`, `app/api`, `src/shared`, `src/anchor`, `PayBlockDialog.tsx`, `payWatch.ts`, `payBlock.ts`, 폴링 훅의 소스 diff는 비어 있다. 기존 정적 `data-testid` 값 삭제·변경 0개이며 동적 값도 기존 템플릿을 유지한다. ADR-015의 비교 재승인 및 데모 서명 조건을 확인했다. 브라우저의 RPC 대상은 같은 출처 `/api/rpc`이며 프로덕션 `.next/static`에서 RPC 환경 변수명, 공급자 키 URL 패턴, `.keys/` 참조가 발견되지 않았다.
- 작업대 포트 9150에 검수용 Next 서버를 띄웠다. Orca Chromium에서 `/`, `/tourist`, `/merchant`, `/creator`를 1440×900과 390×844로 열었다. 첫 화면의 어두운 내비와 스크롤 뒤 밝은 내비를 모두 확인했다. 두 폭에서 로고가 헤더 안에 들어왔고 시연 가로 로고 비율(358:100)이 유지됐다. 페이지 제목·접근성 이름은 「로컬 루프」다. `git grep -n '참여형 경제' Trymind0419/claude-brand -- src/web proc/spec/design`은 일치 0건이다. 토큰 아이콘의 「참」은 지시된 상태다.
- 가게 QR 패널에서 합성 `paid` 응답으로 영수증을 띄웠다. 비어 있던 거래 링크를 이후 `paid` 응답이 채웠으며, 뒤이은 `paid`의 null 필드·`pending`·HTML 502에도 링크와 영수증이 유지됐다. QR 발급 요청의 HTML 502는 연결 문구 한 줄을 보여 줬고 결제 거절 팝업은 열리지 않았다. 성과 리포트에서도 연결 문구만 표시됐다. 관광객의 `POST /api/pay` HTML 502는 `SERVER_UNREACHABLE` 팝업과 재시도 버튼을 띄웠고, `paid` 이후 조회의 HTML 502는 이미 표시된 영수증과 링크를 유지했다. 브라우저에 합성 `demo_sign=false` 설정을 주었을 때 데모 서명 선택은 숨겨졌다.

## 확인 방법과 결과

- 대상 커밋을 `git archive`로 임시 디렉터리에 풀고, 검수 작업대에 설치된 의존성을 복사한 뒤 `cd src/web && bun run typecheck && bun run test && bun run build`를 실행했다. 타입 검사 통과, **47개 테스트 통과**, 빌드 성공. 빌드에서 변경 대상 밖 `src/shared/env.ts`의 동적 파일 추적 경고 2건이 나왔다. 샌드박스 안에서는 하위 Node 프로세스 출력에 제약이 있어 동일 명령을 승인된 권한으로 재실행했다.

| 입력 | `status` | `code` | `message` |
|---|---:|---|---|
| HTML 502·503·504·520~530 전 구간 | 응답 코드 유지 | `SERVER_UNREACHABLE` | 서버에 잠시 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요. |
| HTML 404·500 | 404·500 | `HTTP_404`·`HTTP_500` | 요청을 처리하지 못했어요 (HTTP 404/500 각각) |
| 일반 JSON 오류와 Solana Pay JSON 오류 | 502·409 | 검증 사례 `RPC_ERROR`·`ORDER_ALREADY_PAID` | 작성된 `message`와 `details` 유지. 502 JSON도 형식에 맞으면 동일 |
| `fetch`의 `TypeError` | 0 | `SERVER_UNREACHABLE` | HTML 게이트웨이 오류와 같은 연결 문구 |

## 못 한 것

- 브라우저 결제·주문·RPC 응답은 임시 로컬 서버의 합성 응답으로 검증했다. Phantom 실기기·실제 devnet 거래는 이번 검수에서 실행하지 않았다. 타 작업대와 팀 공유용 9100 서버·터널은 건드리지 않았다.

## 다음 에이전트가 할 일

1. 작성자가 🔴 두 항목을 수정하고 늦은 확정·기존 영수증·연결 실패 경로를 재현한다.
2. Codex가 수정 커밋에서 재검수한다. 통과 뒤 통합 담당이 오너 허락을 받아 병합한다.

## 오너 요약

- 로컬 루프 이름과 워드마크가 PC·휴대폰 두 폭에서 정상적으로 보였습니다.
- 47개 테스트와 빌드가 통과했고 가게 영수증은 연결이 잠시 끊겨도 남았습니다.
- 같은 결제가 늦게 확인될 때 뜨는 문구와 RPC 장애 문구 두 건을 수정해야 합니다.
