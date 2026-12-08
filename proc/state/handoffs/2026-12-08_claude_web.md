# 3b단계 데모 웹 화면 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · claude · `Trymind0419/claude-web` (커밋 `cd3bb21` + 이 인수인계 커밋)
- 단계: 2(개발) — 3b. 다음은 Codex 검수(`/cross-review`) → 지휘자 병합(오너 허락 뒤) → 촬영 전 리셋
- **이후 갱신**: Codex 검수 REJECT(`002c385`) 수정과 그 확인은 [2026-12-08_claude_web-fix.md](2026-12-08_claude_web-fix.md)에 있다. 아래 "명세와 다른 점"·"못 한 것"의 명세 반영도 그 수정에서 했다. §Phantom 표는 2026-12-08 오너 실기기 결과로 고쳤다.

## 한 것 (바뀐 파일 경로)

**새 앱 `src/web/`** (Next.js 16.4.6 App Router · React 19 · Bun workspaces · `node:sqlite`)
- 화면
  - `/merchant`: 가게 A/B 전환, 광고비 금고 예치·인출, 플랫폼 키 인출 시도, 주문 QR(300초/3초, Solana Pay QR·웹 결제 QR, Phantom 바로 열기), 영수증, 변조 거절 확인, 성과 리포트(신규/재방문은 온체인 방문 기록)
  - `/tourist`: 코스 선택, 추천(금고 ≥ 3,000)과 빠진 가게, 내 토큰·포인트·방문
  - `/tourist/pay/[orderId]`: 가게·금액·예상 포인트, 결제 → 온체인 확인 뒤에만 영수증, 예산 부족이면 "보상 없이 결제" 재승인, `DEMO_SKIP_PRECHECK=true`일 때 "결제 시도 (거절 확인용)"
  - `/creator`: 예정 수익 누적·건수·거래별 내역
- API (`src/web/src/app/api/`): `config`, `rpc`(브라우저용 RPC 프록시, 메서드 허용 목록), `orders`, `orders/[id]`, `pay/[id]`(Solana Pay GET/POST/OPTIONS), `tourist/course`, `tourist/[wallet]/summary`, `courses`, `merchants`, `merchants/[id]/dashboard`, `merchants/[id]/tx`, `creators/[id]/earnings`, `demo/{platform-withdraw, platform-summary, tamper-attempt, sign, wallets}`
- 서버 코드 `src/web/src/lib/server/`: `ctx.ts`(시작 때 배치 파일·PDA 검증, platform 키 확인, DB 열기), `db.ts`(스키마 + **서버 시작 때 시드**, `cast_epoch`·cluster가 바뀌면 다시 시드), `pay.ts`(§3.1 순서대로 거래 조립·불변식 검사·공동 서명·`order_attestations` 기록), `orders.ts`, `chain.ts`, `reads.ts`, `demo.ts`, `http.ts`, `route.ts`
- 클라이언트: `src/web/src/components/`(Providers·WalletBar·SplitReceiptCard·QrCode·TopBar), `src/web/src/lib/client/`
- 실행: `src/web/scripts/run.sh`(루트 `.env`·`.ports.env.local` 읽음), `src/web/scripts/tunnel.sh`(cloudflared quick tunnel, WSL 때문에 `--protocol http2`)
- `src/package.json`: `workspaces`에 `web` 한 줄. `src/bun.lock` 갱신
- 3a 산출물(`src/shared/`·프로그램·스크립트)은 고치지 않았다. 거래 조립은 `src/shared/tx.ts`, 주소·IDL은 `src/shared/deployments/devnet.json`·`src/shared/idl/`를 그대로 쓴다.

## 시연 1~6 화면 결과 (devnet, 브라우저 + 데모 서명 보조)

모두 로컬 웹(`localhost:9120`)에서 화면 버튼으로 실행했다. 서명은 `.keys`의 데모 키(화면의 "데모 서명")로 했다.

| 시연 | 결과 | 거래 |
|---|---|---|
| 1 가게 A 100,000 예치 | 성공. 배지 "추천 노출 중 (≥ 3,000)", 관광객 화면에 A·B 추천 | [Deposit](https://explorer.solana.com/tx/4ZoN2M4kCAEeUqoBxYYBEJBCdMnn1CybDgbJ3neNRzNFy2KeJRjJMRNULxqTjiKKPefdeptqm19m4rwkjdcQFZ9t?cluster=devnet) |
| 2 관광객 1 → A 30,000 | 성공. 영수증 가게 +30,000 전액 · 금고 −3,000 · 제작자 1,200 · 포인트 600 · 플랫폼 1,200 · 신규 · 남은 금고 97,000 | [Pay](https://explorer.solana.com/tx/4ZHXLCGrhQUqvMFmv6eU4XhqWUQwaX7PVAPogmkkLGRHCvcVkZA5YNYP1NVPmLFjZ8tndZEuD2pznLMYocMp9gvP?cluster=devnet) |
| 3 거절 | 같은 주문 재결제: 서버 `ORDER_ALREADY_PAID`(사전 검사), 스위치 켜면 "프로그램이 거절함: 이미 결제된 주문입니다". 변조(금액 바꿈): "거절됨 — 공동 서명 검증 실패". 3초 주문: 화면 "주문이 만료되었습니다", 스위치 켜고 10초 뒤 "프로그램이 거절함 … 오류 번호 6001" | 거절이라 거래 없음 |
| 4 관광객 1 → A 5,000 | 성공. 500 → 200·100·200, 재방문 (2회차), 남은 금고 96,500. 리포트 신규 1·재방문 1, 플랫폼 누적 1,400 | [Pay](https://explorer.solana.com/tx/5p7znQ7zFDWKJr9Y3jHb7siu6udqEMFpCVVmaLF4gUmtBY6ueGfrm3rtqThqkW7hCWU5dWfsUEN2KD4JAWTYwjbF?cluster=devnet) |
| 5 인출 권한 | 플랫폼 키 시도: "거절됨 — 6006 Unauthorized · 금고 96,500 → 96,500 (그대로)", 플랫폼 누적 1,400 그대로. 가게 키 전액 인출 → 금고 0, 배지 "추천 노출 중단" | [Withdraw 96,500](https://explorer.solana.com/tx/56aU1rf5gvf8BxGV6YHWae3ubj1E3EYefJdxKaCeAteXBVjwNMPC8niBfn12D1XtMns1tsFtZN8qjPHAH7nQExKY?cluster=devnet) |
| 6 추천 필터 | 금고 0: 관광객 화면에서 A가 "예산이 부족해 추천에서 빠진 코스 가게"로, 추천은 B만. A 3,000 예치 → A 다시 추천 | [Deposit 3,000](https://explorer.solana.com/tx/5sHFb32mRJWKUyaoMZZmBhUCqriWV23YQ4y2dXqc5ZCPUPT97T6nLUHU14pT5mKgKsAC5bN2jkFUDjBvbQ5BkQvs?cluster=devnet) |

추가로 확인한 것
- 제작자 화면: 예정 수익 1,400원 · 2건 (온체인 에스크로 1,400).
- 별도 검증 1 (결제 중 예산 부족): A 금고를 200으로 줄이고([Withdraw 2,800](https://explorer.solana.com/tx/cFEA2jEqd9vDzYb4p5oGoPeBfWrtYas7SCTdc7FdLKeEXrwQpCFP2yNbhYwYPsahZWrwpQs4RbfmgU9WtyL6w6T?cluster=devnet)) 스위치 켠 상태에서 관광객 1이 5,000 결제 시도 → "프로그램이 거절함: 광고 예산 부족 — 보상 없음 · 오류 번호 6002" → "보상 없이 결제" 성공(+5,000 전액, 광고비 0원) [Pay](https://explorer.solana.com/tx/3SSsXyKvfkAdFuAJ14YFGfoT6m3Gknxrt1irrsWHd2eyxabzUAcXdD6b6BPNVnt34wjXVbv7wx3d988NipeJgUaz?cluster=devnet). 뒤에 2,800 다시 예치해 A 금고 3,000으로 되돌림 ([Deposit](https://explorer.solana.com/tx/2PJnW1yPVUriJnRgGcZeBWmi54uEDhpW47ev412tywqyME8fqEwBpdkSjhk9cTKJW9gtetLtkyivBVoLdX2Fe542?cluster=devnet)).
- 코스 밖 결제: 관광객 2(코스 선택 안 함) → B 5,000 → "코스 밖 결제: 보상 없음 (광고비 0원)", 신규 [Pay](https://explorer.solana.com/tx/2zgYef3JNXzYzBwP6swJ6wrjUr22zSKKrzzV39r6Fm5MxfHCTnHisKoBrAzbbwzWejhAKZ53wBXYXoz5vVG2XRza?cluster=devnet).
- 터널 경유(`https://*.trycloudflare.com`): `GET /api/pay/{id}` → `{label, icon}`(icon도 https), 주문의 `solana_pay_url`·`web_pay_url`·`phantom_browse_url`이 https 터널 주소로 나온다.
- `bun run typecheck` 오류 없음, `bun run build` 성공. 빌드 결과 브라우저 묶음(`.next/static`)에 RPC 키 문자열 없음.

## Phantom 실기기 점검 (solana_pay §8) — 2026-12-08 오너 실기기 (점검 종료: 오너 판단 "핵심 경로 동작 확인됨")

오너가 PC 앞에서 Phantom(Testnet Mode, Solana Devnet) **Account 1** `OWNER_WALLET_HIDDEN`로 점검했다 (지휘자 지시 (나): 시드에 없는 새 지갑이라 플랫폼 키·민트 권한으로 devnet SOL 0.2와 결제 토큰 15,000을 보내고 코스를 골라 둠 — [Fund](https://explorer.solana.com/tx/OWNER_TX_HIDDEN?cluster=devnet)). 서버는 `DEMO_SKIP_PRECHECK=true`, cloudflared 터널. 결과는 지휘자가 전달한 오너 답이다.

| # | 항목 | 결과 |
|--:|---|---|
| 1 | Solana Pay QR ① 기본 카메라 ② Phantom 스캐너 → 승인 화면 | ① **OK** — 가게 B 2,000 주문(`…724000`): 승인 화면 → 승인 → PC에 스플릿 영수증(가게 +2,000, 금고 −200 → 80/40/80, 신규) [Pay](https://explorer.solana.com/tx/OWNER_TX_HIDDEN?cluster=devnet) (Success, 71,229 CU, fee payer 3Fex…zdy3, 2번째 서명자 platform BMBX…Jxuz). ② **스캐너를 찾지 못함** — Phantom 앱의 검색창·"+" 메뉴·앱 아이콘 길게 누르기 어디에도 QR 스캐너가 없었다. **촬영은 ① 기본 카메라 경로** |
| 2 | Phantom 바로 열기 QR → 인앱 브라우저·지갑 연결 | 확인 못함 (오너가 생략) |
| 3 | 서명자 2명 거래의 "This dApp could be malicious" 경고 | **안 뜸**. 대신 노란 배너 "This domain is new. Only proceed if you trust this site." (trycloudflare 새 도메인 탓으로 보임). 아이콘·Message(가게 이름) 정상. 토큰은 "−2,000 Unknown"으로 보인다 (결제 토큰 민트에 이름·기호 메타데이터가 없음). SOL −0.001836(Rent 포함), 수수료 0.00001 |
| 4 | Phantom이 거래를 고치는가 | **안 고침** — 위 거래의 메시지 SHA-256 = 서버가 공동 서명할 때 남긴 `order_attestations.message_sha256` (이 주문의 서명 기록 2건 중 2번째와 일치. 로그상 GET→POST 쌍이 약 9초 간격으로 두 번 = 스캔 두 번). 확인 스크립트는 아래 "확인 방법" |
| 5 | Wallet Adapter `signTransaction` | 확인 못함 (오너가 생략. 안 되면 `window.phantom.solana.signTransaction`으로 넘어가게 해 둠) |
| 6 | 약 30초 안 승인 | 측정 못함 (오너 체감상 문제없음) |
| 7 | 시뮬레이션 실패 때 오류 이름 | 서버가 오류(409 `INSUFFICIENT_TOKEN` 등, 그리고 아래 500)를 주면 Phantom은 `message`를 보여 주지 않고 "We couldn't load this transaction request. The QR code may be expired, invalid, or the server is unavailable."만 띄운다 (solana_pay §7에 반영). 만료 QR은 확인 못함. → **프로그램 거절 장면(시연 3·별도 검증 1)은 웹 결제 경로로 찍는다** |

**촬영 경로 결론**: 정상 결제(시연 2·4)는 Phantom + 휴대폰 기본 카메라 + Solana Pay QR로 찍을 수 있다. 거절·재승인 장면은 웹 결제 화면(촬영 PC는 데모 서명 가능)으로 찍는다. 승인 화면의 "This domain is new" 배너와 토큰 "Unknown" 표시는 영상에 그대로 나온다 (고정 도메인·민트 메타데이터는 이번 범위 밖).

점검 중 생긴 문제: 두 번째 시도(`POST /api/pay`)가 **500** `Cannot read properties of undefined (reading 'paymentMint')`였다. 원인은 새 지갑이 아니라, 검수 수정 도중 `assertInvariants`에 체인 Config 인자를 아직 넘기지 않은 파일이 dev 서버에 바로 반영된 것. `cb2c1a5`에서 고쳤고 같은 지갑으로 200 확인. 이후 지휘자 지시로 점검이 끝날 때까지 dev 서버가 읽는 파일은 고치지 않았다 (나머지 수정은 scratchpad 복사본에서 준비).

**촬영 경로 판단 (Q-30) — 점검 전에 쓴 것, 위 결론이 우선**: 실기기 확인 전까지는 **웹 결제 화면 + 데모 서명 보조**로 찍는 것을 권한다. 이 경로는 위 시연 1~6을 devnet에서 끝까지 돌렸다. Phantom 경로로 찍으려면 촬영 전에 오너가 위 7항목을 확인해야 한다. 점검 절차: Phantom Testnet Mode(Solana Devnet) → 오너 터미널에서 `cd src && bun run demo:reset -- --print-import tourist_2`로 키 가져오기(비밀키는 터미널에만) → PC에서 `https://<터널>/merchant` → 가게 B 2,000원 QR → 항목 1~6, 7은 `DEMO_SKIP_PRECHECK=true`로 켜고 3초 주문을 10초 뒤 스캔.

## devnet 끝 상태 (2026-12-08 09:10 KST 무렵)

| 대상 | 상태 |
|---|---|
| 가게 A 금고 | 3,000 (총 예치 105,800 · 총 인출 99,300 · 광고비 누적 3,500), 추천 노출 중. 지갑 토큰 133,500 |
| 가게 B 금고 | 50,000 (변화 없음). 지갑 토큰 **5,000** (코스 밖 결제로 받음, 시드 값 0과 다름) |
| 관광객 1 | 토큰 0, 포인트 700(2회), A 방문 3회, SOL 약 0.0466 |
| 관광객 2 | 토큰 15,000, 포인트 0, B 방문 1회, SOL 약 0.0482 |
| 제작자 에스크로 | 1,400 (보상 결제 2건) |
| 플랫폼 | 토큰 1,400(누적 몫 1,400, baseline 0), 포인트 준비금 700 |
| DB(`data/demo.sqlite`, 커밋 안 됨) | 주문 7건(결제 4 · 만료 3), 관광객 2 코스 선택(1시간 유효) |

**촬영 전 `demo:reset --new-cast`가 필요하다.** 관광객 1 토큰이 0이고 A·관광객의 방문 기록이 남아 시연 2의 "신규"·금액이 다시 나오지 않는다.
- 순서: 웹 서버 끄기 → `cd src && bun run demo:reset -- --new-cast --cluster devnet` → 웹 서버 다시 켜기(`cast_epoch`가 바뀌어 DB 다시 시드) → Phantom을 쓸 거면 새 키 다시 가져오기(`--print-import`).
- `--new-cast`는 가게 A·관광객 1·2·제작자 키를 바꾸고 platform baseline을 다시 잡는다. **가게 B는 그대로**라 B 지갑에 5,000이 남고 금고는 50,000이다(시연 값에는 영향 없음).
- 리셋은 웹을 띄울 작업대(병합 뒤 메인)에서 한다. 그 작업대에 `.env`(`DEVNET_RPC_URL`)와 `.keys/`가 있어야 하고, 바뀐 `src/shared/deployments/devnet.json`은 커밋한다.

## 못 한 것
- Phantom 실기기 점검 7항목 (위).
- 웹 자동 테스트는 없다. 확인은 typecheck·build·devnet 화면 실행뿐이다.
- 명세 문서(`proc/spec/`) 갱신은 하지 않았다(담당 경로 밖). 아래 "명세와 다른 점"을 지휘자가 반영할지 정한다.

## 다음 에이전트가 할 일
1. **Codex**: `Trymind0419/claude-web`를 `/cross-review`. 특히 `src/web/src/lib/server/pay.ts`(불변식·공동 서명·`reward=0` 조건), `demo.ts`(`/api/demo/sign` 제한), `api/rpc/route.ts`(허용 목록), RPC 키가 응답·로그·브라우저에 나가지 않는지.
2. **지휘자**: 오너 허락 뒤 `main` 병합. 아래 "명세와 다른 점"을 `proc/spec/api/reads.md`·`solana_pay.md`에 반영할지(필요하면 ADR) 정한다.
3. **오너(촬영 전)**: `demo:reset --new-cast`, Phantom 경로로 찍을 거면 7항목 점검.

## 함정·결정
- **명세와 다른 점 (검수·명세 반영 필요)**
  - 가게 예치·인출 거래는 서버 `POST /api/merchants/{id}/tx`가 `src/shared/tx.ts`로 **서명 없는 거래를 만들어** 주고, 서명은 가게 지갑(또는 데모 키)이 한다. blockhash·RPC를 서버에만 두려는 선택이다. 요청 지갑이 가게 지갑이 아니면 `WALLET_MISMATCH` 409.
  - 브라우저 체인 읽기·전송은 `POST /api/rpc`(허용 메서드만 Helius로 전달). `/api/config`의 `rpc_url`은 이 프록시 주소다.
  - 데모 서명 보조를 API로 만들었다: `POST /api/demo/sign`, `GET /api/demo/wallets`(reads §6은 "별도 API 계약은 두지 않는다"). `DEMO_MODE=true`일 때만 열리고, fee payer가 그 데모 키이고 모든 명령이 ad_vault일 때만 서명한다.
  - `POST /api/pay/{id}` 응답에 `on_course`·`expect_reward`·`order_record`·`message_sha256`·`last_valid_block_height`를 더 준다(규격이 추가 필드 허용).
- `DEMO_SKIP_PRECHECK`는 서버 시작 때 정해진다. 프로그램 거절(시연 3·별도 검증 1)을 보이려면 `DEMO_SKIP_PRECHECK=true bun run dev`로 다시 켠다. 켜도 일반 결제는 똑같이 된다.
- 결제 성공은 서버가 `OrderRecord` PDA를 읽은 뒤에만 표시한다. 결제 서명은 `getSignaturesForAddress`(OrderRecord, 오래된 순, err 없음, pay 구분자)로 찾는다.
- 보상 없는 결제도 프로그램이 방문 기록을 올린다 → 리포트 "재방문 결제" 건수에 들어간다(코스 매출·광고비에는 안 들어감). 의도와 다르면 검수 때 짚어 달라.
- Next 16.4 dev가 `src/web/AGENTS.md`를 자동으로 만든다 → `next.config.ts`에 `agentRules: false`. `next-env.d.ts`는 `src/web/.gitignore`로 뺐다.
- `bun run build` 경고: `src/shared/env.ts`의 동적 `path.resolve` 때문에 파일 추적이 넓어진다(3a 코드라 그대로 둠, 동작에는 영향 없음). `node:sqlite` ExperimentalWarning도 무해.
- WSL에서 cloudflared는 QUIC이 막혀 530이 난다 → `tunnel.sh`가 `--protocol http2`를 쓴다. 터널 주소는 실행할 때마다 바뀐다. `PUBLIC_BASE_URL`을 비우면 요청의 `x-forwarded-host`로 https 주소를 만든다.
- 휴대폰 지갑은 https만 연다 → 가게 화면을 `localhost`로 열면 QR이 http라 경고 배너가 뜬다. 휴대폰 시연은 터널 주소로 가게 화면을 연다.
- 공용 `api.devnet.solana.com`은 쓰지 않는다(429).
- 알려진 작은 화면 문제: 만료된 주문도 QR이 그대로 보인다(배지 "만료됨"은 뜸). 플랫폼 인출 시도 결과 배너가 뒤의 예치·인출 뒤에도 남는다(당시 숫자).

## 확인 방법
```
cd src && bun install
cd src/web && bun run typecheck          # 오류 없음
cd src/web && bun run build              # 성공 (env.ts 추적 경고 1개)
cd src/web && bun run dev                # http://localhost:<APP_PORT> (.ports.env.local, 이 작업대는 9120)
#   프로그램 거절 시연: DEMO_SKIP_PRECHECK=true bun run dev
#   휴대폰용 https: CLOUDFLARED=<cloudflared 경로> bun run tunnel
```
- 필요한 것: 저장소 루트 `.env`(`.env.example` 참고, `DEVNET_RPC_URL`·`DEMO_MODE=true`), `.keys/`(platform·tourist_1·2·merchant_a·b), `src/shared/deployments/devnet.json`.
- 기대 결과: `/merchant`·`/tourist`·`/creator`가 열리고, 리셋 직후라면 가게 A 금고 없음(예치 기본값 100,000) → 시연 1~6을 위 표대로 재현.
- 빠른 점검: `curl localhost:<APP_PORT>/api/config` → `cluster: devnet`, `demo_mode: true`. `curl -X POST localhost:<APP_PORT>/api/pay/<결제된 주문>` → `ORDER_ALREADY_PAID`.
