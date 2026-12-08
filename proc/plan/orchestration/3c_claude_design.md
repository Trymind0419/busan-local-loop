3c단계 (개정 2026-12-08): 브랜드 + 웹 화면 디자인 구현 (Claude)

> 처음 3c 지시서(`3c_claude_brand.md`, 시안만·코드 금지)를 대체한다. 오너 결정: 웹 레이아웃·코드 작업은 Claude, 생성형 이미지·영상 스토리보드는 Antigravity(`3e_antigravity_images.md`).

## 목표
예선 영상(3분 이내)에 나오는 화면을 「참여형 경제」 브랜드로 다듬어 `src/web`에 **직접 구현**한다. 데이터 흐름·API·검증 규칙은 바꾸지 않고 보이는 부분만 바꾼다. 오늘 안에 끝나 Codex 검수와 촬영으로 넘어갈 수 있어야 한다 (예선 제출 2026-12-09).

## 시작 전에
1. `git merge main` — 3b 웹(`src/web`)과 리허설 결과가 `main`에 있다
2. 읽을 것: `proc/state/CURRENT_STATE.md`(촬영 주의·리허설 결과), `proc/state/handoffs/2026-12-08_claude_web.md`(화면 목록·실행 방법), `proc/state/handoffs/2026-12-08_codex_rereview-claude-web.md`(🟡), `proc/spec/hackathon_guideline.md` §5, `proc/spec/FSD/seed_data.md` §4·§5
3. 지난번 만든 초안은 `output/brand/`에 있다. **`output/`은 `.gitignore` 대상이라 커밋되지 않는다** → 쓸 것은 아래 경로로 옮긴다

## 만들 것 (이 순서로)
1. **브랜드** (먼저 끝내고 status로 중간 보고)
   - 로고·파비콘·앱 아이콘·토큰 아이콘 SVG → `src/web/public/brand/` (커밋됨). Solana Pay 아이콘은 `src/web/public/icon.png` **파일만** 새 앱 아이콘 PNG로 갈아 끼운다 (같은 이름, 서버 코드 `pay.ts`는 그대로 · Phantom 승인 화면에 뜬다 · 정사각, 작은 크기에서도 식별)
   - 디자인 토큰(색·글꼴·간격·모서리·그림자, WCAG AA) → `src/web/src/app/globals.css`의 `:root` 변수. 글꼴은 무료 라이선스만 (예: Pretendard OFL), `src/web/public/fonts/`에 넣거나 시스템 글꼴 대체 (패키지 추가 금지)
   - `proc/spec/design/brand.md`: 로고 의미, 색표(hex), 글꼴·라이선스, 문구 원칙, 토큰 이름·기호 제안("Unknown" 해결용 — 체인 작업은 하지 않는다)
2. **화면 구현** (영상 순서대로, 휴대폰 390폭·PC 1440폭 둘 다 확인)
   - ① 관광객 휴대폰: 코스 선택·추천 가게 ② 관광객 웹 결제 화면 ③ 결제 완료·스플릿 정산 영수증 ④ 가게 PC: 주문 QR·광고비 금고·성과 리포트 ⑤ 제작자 예정 수익 ⑥ 공통 헤더·네비
   - 시연 상태를 빠뜨리지 않는다: 온체인 확인 전 "확인 중" → 확인 뒤에만 성공, 거절(변조·만료 `6001`·플랫폼 인출 `6006`·재결제), 예산 부족 → "보상 없이 결제", 금고 3,000 미만 → 추천에서 숨김
   - 생성형 이미지(가게 카드·코스 히어로)는 Antigravity가 `src/web/public/art/`에 넣는다. 파일 이름은 `3e_antigravity_images.md`의 표를 따른다. **파일이 아직 없어도 화면이 깨지지 않게** (없으면 색 배경) 자리만 만든다. `public/art/`의 파일은 고치지 않는다
3. `proc/spec/design/screens.md`: 화면별 바뀐 점과 스크린샷 경로(커밋하지 않는 `output/design/shots/`에 찍어 두고 경로만 적는다)

## 지킬 것
- API 응답 형태·서버 검증·서명 흐름(`src/web/src/lib/server/`, `src/web/src/app/api/`)과 `src/shared/`·`src/anchor/`는 고치지 않는다. 화면에서 꼭 필요한 표시용 필드가 없으면 `ask`로 지휘자에게 묻는다
- 영상 숫자는 seed_data 기준 (30,000 → 3,000 → 1,200/600/1,200, 5,000 → 500 → 200/100/200). 금액 단위 표기는 기존 규칙, 실제 원화로 오해될 표현은 "검토 필요"
- 로고·아이콘은 직접 만든다. 솔라나·Phantom·부산시 등 실제 기관·회사 로고와 닮지 않게
- 확인은 로컬에서: `bash src/web/scripts/run.sh dev` (작업대 `APP_PORT`). devnet 거래는 화면 확인에 필요한 최소만, `demo:reset` 금지 (촬영 직전에 지휘자가 한다). `.env` 키 출력·커밋 금지
- `cd src/web && bun run typecheck && bun run test && bun run build` 통과
- 권한 창을 줄이려면 `$(...)`·heredoc·`cd <경로> && git`을 쓰지 않는다
- 담당 경로 다시 등록: `bash scripts/board.sh release` 뒤 `AGENT_NAME=claude bash scripts/board.sh claim "브랜드·웹 디자인" src/web/src src/web/public/brand src/web/public/fonts src/web/public/icon.png proc/spec/design proc/spec/README.md` (`src/web` 전체를 등록하면 Antigravity의 `src/web/public/art`와 겹쳐 막힌다. `public/art/`는 손대지 않는다)

## 끝낼 때
1. 커밋 → `/session-handoff`로 `proc/state/handoffs/2026-12-08_claude_design-web.md` (바뀐 화면, 스크린샷 경로, 못 한 것)
2. `bash scripts/board.sh release`
3. worker_done 보고: 브랜치, 커밋, 화면별 스크린샷 경로. 다음은 Codex 검수 → 병합 → 촬영
