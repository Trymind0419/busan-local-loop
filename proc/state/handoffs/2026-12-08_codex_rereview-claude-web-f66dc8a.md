# 4b 거절 확인 버튼 최종 재검수

- 날짜·검수자·브랜치 — 2026-12-08 · Codex · `Trymind0419/codex-review-claude-web`
- 대상 — `Trymind0419/claude-web`의 `f66dc8a`, 추가 변경 범위 `d897244..f66dc8a`. 이 결과는 [직전 검수](2026-12-08_codex_rereview-claude-web-followup.md)의 남은 1건 판정을 갱신한다.
- 최종 판정 — **PASS, 병합 차단 결함 0건.**

## 거절 확인 버튼 — 해결

- `src/web/src/app/tourist/pay/[orderId]/PayView.tsx:220`의 촬영용 버튼은 같은 주문의 부분 서명된 거래를 받아 `src/web/src/lib/client/chain.ts:76`의 `simulateUnsigned`만 호출한다. 시뮬레이션은 `sigVerify: false`, `replaceRecentBlockhash: false`다. 성공하면 변경된 조건과 «보내지 않았습니다» 안내가 나오고 정상 결제 버튼에서 별도로 승인할 수 있다.
- 작업대 포트 9130의 빌드된 앱에서 Orca로 독립 재현했다. B 가게 1,000원 주문의 조회에서만 `budget_short`를 표시하다가 거절 확인을 누르는 순간 실제 미리보기로 돌렸다. 네트워크 기록에는 주문 조립 1건과 RPC 1건만 있었고 서명 보조 호출은 0건이었다. «보내지 않았습니다»와 정상 결제 버튼이 나타났고 체인 조회를 거친 주문 상태는 `pending`이었다.
- 실제 devnet을 조회한 스모크 5건이 통과했다. 유효한 주문 시뮬레이션 통과, 만료 `6001`, 완료 주문의 `OrderRecord` 중복 거절, 호출한 RPC가 `simulateTransaction`뿐임, 유효한 주문도 `pending`으로 유지됨을 확인했다. 완료 주문은 기존 Phantom 시연 거래에서 메타데이터를 읽어 별도 SQLite에 복원했다.

## 회귀 검증과 한계

- `git diff --check d897244..f66dc8a`, `bun run typecheck`, `bun run test` 10/10, `bun run build` 통과. 기존 devnet 거래를 조회하는 2건 RPC 배치는 200과 요청 ID 두 개를 반환했다. 새 시뮬레이션 설정의 `accounts`는 `-32602`로 거절됐다. 직전 검수에서 통과한 데모 서명 경계와 일반 결제 재승인의 코드에는 후속 회귀가 없다.
- `6002`는 클라이언트 오류 분류에서 예산 부족 문구로 변환되는 것까지 확인했다. devnet에서 실제 금고를 줄이는 시험과 현재 커밋의 Phantom 실기기 재시험은 하지 않았다. 본 검수의 devnet 거래 전송은 **0건**이다.
- 브라우저 검증 중 로컬 연결과 브라우저 계측을 바꿔 재시도했다. 최종 브라우저 확인에는 빌드된 서버와 브라우저의 리소스 요청 기록을 사용했다. 관측한 응답과 로그에서 RPC 키는 검출되지 않았다.
- 현황판에 이 결과 파일 경로를 등록해 검수했다.
