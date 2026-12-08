3c단계 (개정 2026-12-08): 브랜드 + 웹 화면 디자인 구현 (Claude)

> 처음 3c 지시서(`3c_claude_brand.md`, 시안만·코드 금지)를 대체한다. 오너 결정: 웹 레이아웃·코드 작업은 Claude, 생성형 이미지·영상 스토리보드는 Antigravity(`3e_antigravity_images.md`).

## 목표
오너 방향 (2026-12-08 11:55): **애플 제품 홈페이지처럼 동적이고 세련되게.** 템플릿·AI 티가 나는 카드 나열은 버린다.
1. 첫 화면 `/`를 스크롤에 따라 이야기가 펼쳐지는 **소개 홈페이지**로 새로 만든다 (심사위원이 링크로 처음 보는 곳, 영상 앞부분 0:00~1:00에 그대로 녹화해 쓴다)
2. 시연 화면(관광객·가게·제작자)은 같은 디자인 언어로 다듬되, **스크롤 효과 없이 쓰기 쉽게** 둔다 (촬영 중 결제가 끊기면 안 된다)
데이터 흐름·API·검증 규칙은 바꾸지 않는다. 예선 제출이 2026-12-09이므로 오늘 안에 Codex 검수와 촬영으로 넘어가야 한다.

## 시작 전에
1. `git merge main` (3b 웹 `src/web`과 리허설 결과가 `main`에 있다)
2. 읽을 것: `proc/state/CURRENT_STATE.md`(촬영 주의·리허설 결과), `proc/state/handoffs/2026-12-08_claude_web.md`(화면 목록·실행 방법), `proc/state/handoffs/2026-12-08_codex_rereview-claude-web.md`(🟡), `proc/spec/hackathon_guideline.md` §5·§6, `proc/spec/FSD/seed_data.md` §4·§5, `proc/spec/business_model.md`, `proc/spec/pitch_qna.md`
3. 지난번 초안은 `output/brand/`에 있다. **`output/`은 `.gitignore` 대상이라 커밋되지 않는다** → 쓸 것은 아래 경로로 옮긴다
4. **디자인 기준: `~/workspace/solana_proj/output/design/concept-b/index.html` (시안 B, 오너 승인 2026-12-08 "너무 좋아")**. 브라우저로 스크롤하며 본다. 구간·문구·움직임(광안대교 불빛 캔버스, 액자로 줄어드는 첫 화면, 낱말이 진해지는 문장, 고정 휴대폰, 로고 원이 펼쳐지는 배분 막대, 금고 거절 장면, 해변 경로)을 그대로 살려 Next.js로 옮긴다. 패키지 없이 쓴 코드라 그대로 옮길 수 있다
5. 결제 막힘 팝업은 3f(`3f_claude_payblock.md`, claude-web 작업대)가 지금 만든다. 시연 화면(가게·관광객 결제)은 **3f가 main에 병합된 뒤** `git merge main`하고 손댄다. 팝업 부품(`PayBlockDialog`)은 새 디자인으로 다듬기만 한다

## 만들 것 (이 순서로, 단계마다 스크린샷과 함께 status 보고)
1. **브랜드 토큰** (~13:00)
   - 로고·파비콘·앱 아이콘·토큰 아이콘 SVG → `src/web/public/brand/`. Solana Pay 아이콘은 `src/web/public/icon.png` **파일만** 새 앱 아이콘 PNG로 갈아 끼운다 (같은 이름, `pay.ts`는 그대로, Phantom 승인 화면에 뜬다)
   - 디자인 토큰(색·글꼴·크기 단계·간격·모서리·움직임 시간) → `globals.css` `:root`. 글꼴은 무료 라이선스만 (Pretendard OFL 등, `src/web/public/fonts/`). 애플 SF Pro 등 라이선스가 막힌 글꼴은 쓰지 않는다
   - `proc/spec/design/brand.md`: 로고 의미, 색표, 글꼴·라이선스, 움직임 원칙, 토큰 이름·기호 제안("Unknown" 해결용, 체인 작업은 하지 않는다)
2. **소개 홈페이지 `/`** — 이번 작업의 중심. 화면 전체를 쓰는 구간들을 스크롤로 넘기는 구조, 아주 큰 글자와 넉넉한 여백, 어두운(밤바다)·밝은 구간 교차. 구간마다 움직임은 하나씩만, 스크롤에 붙은 움직임(고정된 화면 위로 설명이 바뀜, 크기·투명도 전환, 숫자 올라감, 배분 막대 차오름)
   - ① 첫 화면: 광안리 밤바다 그림(`/art/hero-course.webp`, 휴대폰은 `/art/hero-course-mobile.webp`) 위 큰 한 줄. 스크롤하면 그림이 둥근 틀로 줄어들며 다음 구간으로
   - ② 문제: 광고비는 먼저 내고 결과는 나중. 숫자는 `business_model.md`의 출처 있는 값만, 쪽 아래 출처 표기
   - ③ 작동 방식: 휴대폰 틀을 화면에 고정하고, 스크롤에 따라 코스 선택 → QR 결제 → 영수증으로 바뀐다. 휴대폰 안은 **실제 화면 부품을 고정 데이터로 그린 것** (AI 이미지 아님)
   - ④ 배분: 결제 30,000원 → 가게 전액, 금고 광고비 3,000원 → 1,200 / 600 / 1,200. 로고의 세 띠와 같은 40:20:40 막대가 스크롤에 맞춰 차오른다
   - ⑤ 왜 솔라나: 한 거래 안에서 나뉘고 누구나 탐색기로 확인. 리허설 실제 devnet 거래 링크(`CURRENT_STATE.md`)를 건다. 수수료·속도 숫자는 출처가 있을 때만
   - ⑥ 부산: 광안리 코스, 가게 A·B, 코스 제작자, 금고 3,000원 미만이면 추천에서 빠짐
   - ⑦ 데모 열기: 가게(PC) · 관광객(휴대폰) · 제작자 입구 (지금 `/`의 카드 셋을 대신한다)
   - 아래: "devnet 테스트, 1토큰=1원 테스트 토큰" 안내와 출처. 규제 관련 표현은 단정하지 않는다
   - 구현: **패키지 추가 없이** CSS(`position: sticky`, `animation-timeline: view()`/`scroll()`)와 IntersectionObserver로. `transform`·`opacity`만 움직여 촬영 PC에서 끊김 없이. `prefers-reduced-motion`이면 움직임 없이 다 보이게. 휴대폰 390폭에서도 자연스럽게. 꼭 라이브러리가 필요하면 `ask`로 먼저 묻는다
   - 홈페이지 스타일은 `src/web/src/app/(landing)` 또는 `components/landing/` 아래 따로 두어 시연 화면 CSS와 섞이지 않게
   - 방향은 시안 B로 확정됐다. ①~⑦을 옮긴 뒤 스크린샷으로 status 보고. 데모 입구 링크는 같은 서버의 `/merchant`·`/tourist`·`/creator` 상대 경로로
3. **시연 화면 다듬기** — 홈페이지와 같은 글꼴·색·크기 단계. 모든 칸을 같은 둥근 카드로 감싼 모습, 알약 배지 남발, "A · B · C" 가운뎃점 나열, ✔·→ 기호를 걷어낸다
   - 영상 순서: ① 관광객 코스·추천 가게 ② 웹 결제 ③ 결제 완료·스플릿 영수증 (홈페이지 ④의 막대와 같은 부품) ④ 가게 PC: 주문 QR(가장 크게)·광고비 금고(3,000원 기준선)·성과 ⑤ 제작자 예정 수익 ⑥ 공통 헤더
   - 움직임은 상태가 바뀔 때만 (영수증이 뜰 때 막대가 차오름, QR 결제 대기, 성공 표시). 스크롤 효과는 넣지 않는다
   - 데모 서명 선택은 화면 아래 접을 수 있는 "시연 도구" 줄로 옮긴다
   - 시연 상태를 빠뜨리지 않는다: 온체인 확인 전 "확인 중" → 확인 뒤에만 성공, 거절(변조·만료 `6001`·플랫폼 인출 `6006`·재결제), 예산 부족 → "보상 없이 결제", 금고 3,000 미만 → 추천에서 숨김
4. 그림은 Antigravity가 `src/web/public/art/`에 넣는다 (`3e_antigravity_images.md` 표). **파일이 아직 없어도 깨지지 않게** (없으면 밤바다색 배경). `public/art/`는 고치지 않는다
5. `proc/spec/design/screens.md`: 화면별 바뀐 점과 스크린샷 경로(`output/design/shots/`, 커밋 안 함). 홈페이지는 스크롤 구간별로 찍는다

## 지킬 것
- API 응답 형태·서버 검증·서명 흐름(`src/web/src/lib/server/`, `src/web/src/app/api/`)과 `src/shared/`·`src/anchor/`는 고치지 않는다. 화면에서 꼭 필요한 표시용 필드가 없으면 `ask`로 지휘자에게 묻는다
- 영상 숫자는 seed_data 기준 (30,000 → 3,000 → 1,200/600/1,200, 5,000 → 500 → 200/100/200). 금액 단위 표기는 기존 규칙, 실제 원화로 오해될 표현은 "검토 필요"
- 로고·아이콘은 직접 만든다. 솔라나·Phantom·부산시 등 실제 기관·회사 로고와 닮지 않게. "애플 같은 느낌"은 구조와 움직임만 참고한다 (애플의 문구·이미지·제품 사진·글꼴을 가져오지 않는다)
- 확인은 로컬에서: `bash src/web/scripts/run.sh dev` (작업대 `APP_PORT`). devnet 거래는 화면 확인에 필요한 최소만, `demo:reset` 금지 (촬영 직전에 지휘자가 한다). `.env` 키 출력·커밋 금지
- `cd src/web && bun run typecheck && bun run test && bun run build` 통과
- 권한 창을 줄이려면 `$(...)`·heredoc·`cd <경로> && git`을 쓰지 않는다
- 담당 경로 다시 등록 (1·2단계): `bash scripts/board.sh release` 뒤 `AGENT_NAME=claude bash scripts/board.sh claim "브랜드·소개 홈페이지" src/web/src/app/page.tsx src/web/src/app/layout.tsx src/web/src/app/globals.css src/web/src/app/(landing) src/web/src/components/landing src/web/src/components/TopBar.tsx src/web/public/brand src/web/public/fonts src/web/public/icon.png proc/spec/design proc/spec/README.md`
  - 3단계(시연 화면) 전에: 3f 병합 확인 → `git merge main` → release 뒤 `src/web/src/app/merchant src/web/src/app/tourist src/web/src/app/creator src/web/src/components`를 더해 다시 claim
  - `src/web` 전체를 등록하면 Antigravity의 `src/web/public/art`, 3f의 서버·시연 화면 경로와 겹쳐 막힌다. `public/art/`는 손대지 않는다

## 끝낼 때
1. 커밋 → `/session-handoff`로 `proc/state/handoffs/2026-12-08_claude_design-web.md` (바뀐 화면, 스크린샷 경로, 못 한 것)
2. `bash scripts/board.sh release`
3. worker_done 보고: 브랜치, 커밋, 화면별 스크린샷 경로. 다음은 Codex 검수 → 병합 → 촬영 (홈페이지 스크롤 녹화가 영상 앞부분이 된다)
