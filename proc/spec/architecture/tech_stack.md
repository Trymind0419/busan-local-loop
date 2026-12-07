# 기술 환경 — `[확정]`

2026-12-01 유저가 [기술 구축방안](../../research/20261201_솔라나기술_강조활용_구축방안.md)의 권장안을 확정했다 ([ADR-008](../decisions/ADR-008_기술스택_웹앱_Anchor.md)). 무엇을 온체인에 두는지는 [ADR-007](../decisions/ADR-007_광고비차감배분_온체인실행.md)·[ADR-009](../decisions/ADR-009_첫결제판정_포인트_수수료_지갑.md)와 [data_model §3](data_model.md)을 본다.

## 1. 스택

| 영역 | 결정 | 근거 |
|---|---|---|
| 프로젝트 유형 | 웹앱: 가맹점은 PC 브라우저, 관광객은 휴대폰 브라우저 + 휴대폰 지갑 | ADR-008 |
| 웹 (화면 + API) | Next.js + TypeScript | ADR-008 |
| 온체인 프로그램 | Anchor 1.x (Rust). 광고비 금고 프로그램 1개 | ADR-007, ADR-008 |
| 결제 토큰 | 토큰 확장(Token-2022), 소수점 0. 토큰 주소는 설정값 | ADR-008 |
| QR 결제 | Solana Pay transaction request. 지갑이 열지 못하면 일반 주문 QR → 고객 웹 화면 → 연결한 지갑에서 승인 | ADR-008, PRD §5 |
| 네트워크 수수료 | 수수료 대납은 후속. 데모는 관광객 지갑이 devnet SOL로 낸다 | [ADR-011](../decisions/ADR-011_PRD기준_데모범위_재정의.md) |
| 관광객 지갑 | Phantom (devnet 테스트넷 모드) | ADR-009 |
| 서버 장부 DB | SQLite (코드 저장소의 `data/`). 코스·화면 데이터와 조회용 기록. 결제 결과는 온체인 거래가 기준 | ADR-008, PRD §5 |
| 로컬 테스트 | Surfpool에서 정상·실패 조건 재현 | PRD §5 |
| 네트워크 | devnet (처음부터 끝까지 시연, 거래 링크 수집) | ADR-008 |
| 기념 NFT | 후속 범위. 붙일 때 Metaplex Core 검토 | ADR-011 |
| 제작자 원화 지급 | 은행 또는 정산 파트너 API (해커톤 범위 밖) | md §4 |

## 2. 개발 환경

- 윈도우 + WSL2(Ubuntu `Ubuntu`, Ubuntu 26.04) + Anchor CLI. 첫날 개념 익히기는 솔라나 플레이그라운드(브라우저)에서 한다.
- **프로젝트 전체(하네스 문서 + 코드)를 WSL 안 폴더에 두고 GitHub 저장소로 관리한다** (2026-12-05 구글 드라이브에서 이전). Rust `target/`과 `node_modules`의 파일 수만 개가 드라이브에 동기화되며 느려지거나 충돌하는 것을 막는다.
  - WSL에서는 구글 드라이브(G:)가 보이지 않는다. 드라이브의 자료를 가져올 때는 Windows에서 `\\wsl.localhost\Ubuntu\home\<user>\...`로 복사한다.
- 런타임: Python 3.14 (시스템 `/usr/bin/python3.14`) + uv, Node.js v24.10.0 (nvm, 2026-12-07 실측). 프롬프트 기록 훅은 `uv run --python 3.14`로 실행되며 리눅스에서 그대로 동작한다 (2026-12-05 확인).
- 도구의 실측 버전(Anchor CLI 1.1.2, Solana CLI 3.1.10, Surfpool 1.9.0, Node v24.10.0, bun 1.4.5 — 2026-12-07)과 빌드·테스트·배포 명령은 [onchain_program §0.1·§11](onchain_program.md)이 기준이다.
- devnet SOL은 공식 faucet으로 미리 확보한다. 운영자(`platform`) 지갑은 프로그램 배포 때문에 2.5 SOL 이상이 필요하다 ([open_questions Q-31](../decisions/open_questions.md)). 8시간에 2회로 제한되고, GitHub 로그인 시 한도가 오른다 ([구축방안 §5](../../research/20261201_솔라나기술_강조활용_구축방안.md)). 수수료 대납이 후속이므로 **관광객 시연 지갑(2개)에도 devnet SOL을 미리 넣어 둔다.**

## 3. 실행·배포 정책

- 해커톤 데모는 devnet에서만 실행한다. 메인넷 배포, 실제 원화 입출금은 하지 않는다.
- 영상 촬영: 로컬 서버 + HTTPS 터널. 휴대폰 지갑이 HTTPS 주소로 접속해야 한다.
- 심사위원이 직접 눌러 볼 라이브 링크가 필요하면 Vercel + 호스팅 DB로 옮긴다 (디스코드 제출 형식 확인 후).
- 개발용 영구 데이터(SQLite)는 코드 저장소의 `data/`에 둔다. CLAUDE.md의 `data/` 규칙을 코드 저장소에 적용한 것이다.

## 4. 이전 시연 구현 (참고)

- md에 따르면 Python 기반 시연(`qr_showcase.py`, `course_ledger.py`, SQLite 메모리 장부)과 HTML 데모가 있었다.
- **이 프로젝트 폴더에는 해당 파일이 없다.** 필요하면 유저에게 원본을 받아 `input/`에 넣는다.
