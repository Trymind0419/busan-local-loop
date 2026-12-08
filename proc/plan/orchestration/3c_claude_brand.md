> **대체됨 (2026-12-08)** → [3c_claude_design.md](3c_claude_design.md) (웹에 직접 구현) · [3e_antigravity_images.md](3e_antigravity_images.md) (생성형 이미지·스토리보드)

3c단계: 로고·브랜드와 화면 레이아웃 시안 (Claude)

## 목표
「참여형 경제」의 로고·브랜드 기준과, 예선 영상(3분 이내)에 나오는 화면의 개선 시안을 만든다. 다음 단계(디자인 구현 작업대)가 이 결과만 보고 `src/web` 화면을 고칠 수 있어야 한다. **코드(`src/`)는 고치지 않는다.**

- 예선 제출이 2026-12-09다. 오늘 안에 끝나는 범위로 한다. 브랜드(1번)를 먼저 끝내 중간 보고하고, 화면 시안(2번)으로 넘어간다.
- 지금 3b 웹(`Trymind0419/claude-web`)은 Codex 재검수 중이라 `main`에 아직 없다. 병합되면 지휘자가 알린다. 그 뒤 `git merge main`으로 받아 실제 화면을 띄워 비교할 수 있다. 그 전에는 `git show Trymind0419/claude-web:<경로>`로 코드를 읽는다 (그 작업대의 파일은 열거나 고치지 않는다).

## 먼저 읽을 것
1. `CLAUDE.md`, `AGENTS.md` "멀티 에이전트 협업", `proc/state/CURRENT_STATE.md`
2. `proc/spec/hackathon_guideline.md` (심사 기준 §5, 특히 #3 동작하는 데모·#4 솔라나가 필요한 이유·#5 부산 연결·#8 전달력, 금지 사항 — 남의 저작물·개인정보)
3. `proc/spec/prd_hackathon.md` (제품 목표, 시연 1~6), `proc/spec/FSD/seed_data.md` §4·§5 (화면에 나오는 숫자와 이름의 기준)
4. `proc/spec/architecture/claude_design/README.md`, `1_prd_simple/board_text.md` (흐름·구조 참고. 숫자는 낡음)
5. 3b 화면: `git show Trymind0419/claude-web:proc/state/handoffs/2026-12-08_claude_web.md`(화면 목록, Phantom 실기기 결과), `git show Trymind0419/claude-web:src/web/src/app/...`(페이지), `.../components/...`, `.../app/globals.css`
6. 오늘 오너가 찍은 실제 화면 (있을 때만, `/tmp`라 사라질 수 있다):
   - 가게 PC 화면: `/tmp/orca-paste-1796690804089-1a645b04-94e7-4cc9-985c-3ec66e311e2f.png`
   - Phantom 승인 화면: `/tmp/orca-paste-1796690782325-4b158887-e4c6-4b1b-baab-ed790fa42f88.png` ("-2,000 Unknown" 토큰, "This domain is new" 배너, 아이콘·Message 표시)

## 만들 것
1. **브랜드** — `proc/spec/design/brand.md` + `output/brand/`
   - 로고: 심볼, 워드마크(한글 「참여형 경제」), 가로 조합, 파비콘. 직접 그린 SVG. 밝은·어두운 배경 둘 다
   - 정사각 앱 아이콘 SVG (Solana Pay `GET` 응답의 `icon`과 Phantom 승인 화면에 쓰인다. 작은 크기에서도 알아볼 것)
   - 결제 테스트 토큰 아이콘과 이름·기호 제안 (지금 Phantom에 "Unknown"으로 보인다. 메타데이터를 붙이는 체인 작업은 다음 단계에서 따로 정한다)
   - 색 (기본·보조·상태색: 성공·거절·경고·정보, 각 hex와 글자 대비 WCAG AA 확인), 글꼴 (무료 라이선스만, 라이선스 이름 기록. 예: Pretendard OFL), 숫자 표기, 아이콘 선, 모서리·그림자·간격 단위
   - 바로 붙여 쓸 디자인 토큰: CSS 변수 블록 (`:root { --color-… }`)
   - 브랜드 톤: 한 줄 정의, 화면 문구 원칙 (짧게, 숫자로, 블록체인 용어는 필요한 곳에만)
2. **화면 레이아웃 시안** — `output/design/mockups/*.html` + 스크린샷 `output/design/mockups/shots/*.png` + `proc/spec/design/screens.md`
   - 대상 (영상 순서대로): ① 관광객 휴대폰 코스 선택·추천 ② 관광객 휴대폰 웹 결제 화면 ③ 결제 완료·스플릿 정산 영수증 ④ 가게 PC 화면 (주문 QR, 광고비 금고, 성과 리포트) ⑤ 제작자 예정 수익 (짧게)
   - 휴대폰은 390×844, PC는 1440 폭. 숫자·이름은 seed_data 기준 (예: 30,000 → 광고비 3,000 → 1,200 / 600 / 1,200, 재방문 5,000 → 500 → 200 / 100 / 200)
   - 시연에서 보여야 하는 상태를 빠뜨리지 않는다: 온체인 확인 전 "확인 중" → 확인 뒤에만 성공, 거절(재결제·변조·만료·플랫폼 인출 `6006`), 예산 부족 → "보상 없이 결제" 재승인, 금고 3,000 미만 → 추천에서 숨김
   - 각 HTML은 파일 하나로 열린다 (외부 CDN 없이). 스크린샷은 Orca 브라우저로 찍는다
   - `screens.md`: 화면별 레이아웃 명세, 그리고 **지금 3b 화면 대비 고칠 목록** (파일 경로, 우선순위 Must/Should, 영상에 나오는지). 데이터 흐름·API·문구 규칙은 바꾸지 않고 보이는 부분만 바꾸는 범위로 적는다
3. `proc/spec/README.md` 목록에 `design/` 두 문서를 한 줄씩 더한다

## 지킬 것
- 로고·아이콘은 직접 만든다. 솔라나·Phantom·부산시 등 실제 기관·회사의 로고나 상표를 쓰거나 닮게 만들지 않는다. 광안리 바다·다리 같은 풍경 모티프는 괜찮다
- 금액 단위 표기는 seed_data를 따른다. 실제 원화로 오해될 수 있는 표현은 "검토 필요"로 표시만 한다 (규제 단정 금지)
- 개인정보·실제 지갑 주소를 시안에 넣지 않는다 (시드의 시연용 주소·가짜 값만)
- 비밀·키 파일과 `.env*`는 읽거나 커밋하지 않는다
- 권한 창을 줄이려면 명령에 `$(...)`·`<(...)`·heredoc·`export PATH=`·`cd <경로> && git`을 쓰지 않고, 파일은 Write/Edit 도구로 쓴다
- 담당 경로 등록: `AGENT_NAME=claude bash scripts/board.sh claim "브랜드·화면 시안" proc/spec/design output/brand output/design proc/spec/README.md`

## 끝낼 때
1. 브랜드(1번)가 끝나면 커밋하고 status로 중간 보고: 로고 스크린샷 경로, 색·글꼴 요약
2. 전부 끝나면 `/session-handoff`로 `proc/state/handoffs/2026-12-08_claude_brand.md` (만든 것, 디자인 구현 작업대가 할 일 순서, 못 한 것)
3. `bash scripts/board.sh release`
4. 보고 본문에 브랜치 이름, 커밋, 시안 스크린샷 경로, 구현 우선순위 상위 5개

## 끝난 증거
`output/brand/`의 로고 SVG와 `output/design/mockups/shots/`의 화면 시안 스크린샷 ①~④, 그리고 `proc/spec/design/screens.md`의 "고칠 목록".
