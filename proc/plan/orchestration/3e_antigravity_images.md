3e단계: 생성형 이미지와 3분 영상 스토리보드 (Antigravity)

> 오너 방향 (2026-12-08 11:55): 웹 첫 화면을 **애플 제품 홈페이지처럼 스크롤로 펼쳐지는 소개 페이지**로 만든다 (Claude, `3c_claude_design.md`). 그래서 첫 화면 그림(`hero-course`)이 가장 중요하다. 고급 사진 같은 질감, 글자 없는 넓은 여백, 과장된 AI 느낌(번쩍이는 빛줄기·보라 그라데이션) 금지.
>
> 오너 결정 (2026-12-08): 생성형 이미지·영상 스토리보드는 Antigravity, 웹 레이아웃·코드·SVG 로고는 Claude(`3c_claude_design.md`). 네가 쓴 계획서 `proc/plan/2026-12-08_생성형이미지_스토리보드_계획.md`를 이어서 한다.

## 바뀐 점 (계획서 대비)
- **`output/`은 `.gitignore` 대상이라 커밋되지 않는다.** 웹에 쓰는 이미지는 `src/web/public/art/`에 웹용으로 줄인 판을 커밋하고, 원본은 `output/generated-images/`(로컬)에 둔다. 스토리보드는 `proc/plan/2026-12-08_storyboard_3min.md`로 커밋한다
- 로고·앱 아이콘·토큰 아이콘은 Claude가 SVG로 만든다(작은 크기·Phantom 승인 화면용). 계획서의 #4·#5는 **영상용 무드 아트로만** 만들고, 로고로 쓰지 않는다
- 톤: 오너가 고른다 (계획서 옵션 A/B/C). 색은 Claude 브랜드 초안과 맞춘다: 노을 `#F0694A`, 물빛 `#16A394`, 바다 `#1559B8`, 밤바다 `#0E2440` (Claude가 바꾸면 `src/web/public/brand/`·`proc/spec/design/brand.md`를 따른다)

## 만들 것
1. 이미지 (Must 먼저): 아래 이름으로 `src/web/public/art/`에 저장한다. Claude가 이 이름으로 화면 자리를 만든다
   | 파일 | 용도 | 크기 |
   |---|---|---|
   | `hero-course.webp` | 소개 홈페이지 첫 화면 전체 배경 + 관광객 코스 히어로 (#1). 광안리 밤바다·광안대교 불빛, 위쪽에 큰 글자가 올라갈 어두운 여백 | 2400×1350, 600KB 이하 |
   | `hero-course-mobile.webp` | 같은 장면의 휴대폰 세로판 | 1080×1920, 400KB 이하 |
   | `store-a.webp` | 가게 A 광안리 파도 카페 카드 (#2) | 800×600, 200KB 이하 |
   | `store-b.webp` | 가게 B 광안리 등대 소품샵 카드 (#3) | 800×600, 200KB 이하 |
   - 영상 전용 컷(#6 썸네일, #7 문제 대비, #8 돈의 흐름, #4·#5 무드)은 `output/generated-images/`에만 둔다 (커밋 안 함, 영상 편집용)
   - 이미지 안에 글자(특히 한글)를 넣지 않는다. 실존 상호·간판·로고·화폐 도안·실제 인물 얼굴 금지
2. 스토리보드 `proc/plan/2026-12-08_storyboard_3min.md` — 2분 50초 안. 컷마다 시간·화면(실제 웹 화면/생성 이미지/탐색기)·자막·나레이션. 기준:
   - 시연 숫자는 `proc/spec/FSD/seed_data.md` §4·§5, 촬영 순서와 주의는 `proc/state/CURRENT_STATE.md`의 "촬영 준비" (특히: 시연 3 재결제 거절은 **관광객 2의 소액 주문**으로 찍는다, 결제는 휴대폰 **기본 카메라 → Phantom**, 프로그램 거절은 웹 화면, 영수증이 뜬 뒤 녹화)
   - 시장 숫자는 출처와 함께 (`proc/spec/business_model.md`, `proc/spec/pitch_qna.md`, `output/market-evidence/`). 출처 없는 숫자는 넣지 않는다. 규제는 "검토 필요"
   - 영상 앞부분(문제·작동 방식·배분)은 Claude가 만드는 **소개 홈페이지 `/`를 스크롤하며 녹화**한 화면을 쓴다. 영상 전용 컷(#7·#8)은 홈페이지로 대신할 수 없을 때만 만든다
   - 심사 기준 #3 동작하는 데모, #4 솔라나가 필요한 이유, #5 부산 연결, #8 전달력이 어느 컷에 있는지 표시
3. 끝나면 `/hackathon-check` 관점으로 스스로 점검한 결과를 스토리보드 맨 아래에 적는다

## 지킬 것
- `src/web/public/art/` 말고는 `src/`를 고치지 않는다 (나머지 `src/web`은 Claude 담당)
- 시작 전에 `git merge main`. 현황판 다시 등록: `bash scripts/board.sh release` 뒤 `AGENT_NAME=antigravity bash scripts/board.sh claim "생성형 이미지·스토리보드" src/web/public/art output/generated-images proc/plan/2026-12-08_storyboard_3min.md proc/plan/2026-12-08_생성형이미지_스토리보드_계획.md`
- 비밀·키 파일과 `.env*`는 읽거나 커밋하지 않는다

## 끝낼 때
1. 커밋 → `proc/state/handoffs/2026-12-08_antigravity_images.md` (만든 파일, 생성 도구·프롬프트 요약, 못 한 것)
2. `bash scripts/board.sh release`
3. 오너에게 브랜치·커밋·이미지 경로를 알린다
