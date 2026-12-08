현황판 미등록(권한): 담당 경로 `proc/state/handoffs/2026-12-08_codex_confirm-claude-web-8ac2dcf.md`

# 4b 데모 웹 `8ac2dcf` 최종 확인 2

- 날짜·에이전트·브랜치 — 2026-12-08 · Codex · `Trymind0419/codex-review-claude-web`
- 검수 범위 — `Trymind0419/claude-web`의 `f66dc8a..8ac2dcf`. [직전 검수](2026-12-08_codex_confirm-claude-web-f66dc8a.md)의 공개 RPC 🔴 1건과 이번 수정이 중계·거절 확인 버튼에 미친 영향을 확인했다.
- 판정 — **PASS. 남은 🔴 0건.**

## 한 것

| 항목 | 근거 |
| --- | --- |
| 시연 스위치·거래 발급 확인 | `src/shared/env.ts:80`에서 `DEMO_SKIP_PRECHECK` 값이 정확히 `true`일 때 켜진다. `src/web/src/lib/server/rpcGuard.ts:48–63`에서 거래의 메시지 바이트를 해시하고, `src/web/src/app/api/rpc/route.ts:76–93`에서 120초 이내의 `order_attestations.message_sha256`을 대조한다. `/api/pay`로 실제 발급한 거래로 이 경로를 확인했다. 스위치를 끄면 최근 발급 거래도 `-32601`, 스위치를 켠 상태에서 미발급 메시지·121초 전 발급 기록·허용 밖 설정은 `-32602`였다. 거절된 요청은 모의 RPC에 도착하지 않았다. |
| 서버 설정 및 재직렬화 | `rpcGuard.ts:12–17,63`과 `route.ts:90–108`에서 요청의 설정을 교체한 뒤 다시 직렬화한다. 로컬 요청과 `cf-connecting-ip`·`cf-ray`를 붙인 요청 모두 사용자 설정을 `true`로 줘도 모의 RPC에는 `{ encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" }`만 도착했다. |
| 단건·배치 | `getSignatureStatuses` 단건과 `getSignatureStatuses`·`simulateTransaction`·`getTransaction` 혼합 배치가 배열 형식과 ID 순서를 유지했다. 미발급 거래를 포함한 배치는 upstream 호출 0건이었다. 스위치를 끈 뒤에도 서명 상태 단건은 통과했다. |
| 거절 확인 버튼 | Orca 브라우저에서 만료된 테스트 주문의 버튼을 한 번 눌렀다. 모의 RPC가 반환한 `6001`을 화면이 “프로그램이 거절함: 주문이 만료되었습니다”로 표시했다. `simulateTransaction` 1건, `sendTransaction` 0건, 관광객 서명란은 비어 있었고 주문은 `pending`이었다. |

## 확인 방법

- `git diff --check f66dc8a..8ac2dcf` 통과. 검수 커밋과 동일 잠금 파일의 의존성을 Git에서 제외한 `output/codex-confirm-8ac2dcf/`에 준비했다.
- 복사본의 `src/web`에서 `bun run test`와 `bun run typecheck` 통과. `bun run test`는 파일 2개를 집계하므로 `node --test --test-isolation=none --import tsx tests/*.test.ts`로 개별 **17/17**을 확인했다.
- 같은 복사본에서 `SOLANA_CLUSTER=localnet bun run build` 성공. 샌드박스에서 TypeScript 하위 프로세스 출력을 읽지 못해 승인 후 재실행했다. 기존 Turbopack 파일 추적 경고 2건과 SQLite 실험 기능 경고가 있었다.
- 복사본 루트에서 `source ../../.ports.env.local && node output/confirm.mjs "$APP_PORT" "$RPC_PORT"`로 모의 RPC 및 브라우저 검증을 실행했다. 별도 SQLite와 검증용 임시 플랫폼 키를 사용했다. 작업대 포트는 웹 9130, RPC 8929였다. 실행 뒤 서버·RPC·브라우저 탭을 닫고 임시 키를 삭제했다. devnet 거래 전송 0건, `demo:reset` 0회.

## 범위와 다음

로컬 응답기로 RPC 중계와 오류 표시까지 검증했다. 온체인 시뮬레이션은 실행 범위 밖이었다. 이 수정에 남은 🔴는 없으며, 통합 여부는 지휘자가 오너 승인 후 결정한다.
