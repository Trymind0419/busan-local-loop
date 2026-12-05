"""공용 프롬프트 로깅 훅 — Claude Code · Codex CLI · Gemini CLI 가 모두 이 파일 하나를 호출합니다.

유저 프롬프트를 proc/archive/prompts/YYYY-MM-DD.md 에 기록합니다.

실행 (각 에이전트 설정 파일에 들어 있음):
    uv run -q --no-project --python 3.14 python -I .agents/hooks/log_user_input.py --agent <claude|codex|gemini>

- 기준 버전: Python 3.14 (2026-12 기준 bugfix 지원 중인 가장 성숙한 최신 계열, 지원 종료 2030-10).
  표준 라이브러리만 쓰고 3.10 이상 문법만 사용하므로 3.10 ~ 3.15 어디서 돌려도 동작합니다.
- python3 같은 특정 명령 이름에 의존하지 않습니다. uv 가 3.14 인터프리터를 찾아 실행합니다.
- -I(격리 모드): 환경변수·사용자 패키지·스크립트 폴더의 같은 이름 모듈에 영향받지 않게 합니다.
- 로깅이 실패해도 에이전트 실행은 절대 막지 않습니다 (항상 exit 0).
"""

from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path

# Claude·Codex 는 훅의 stdout 을 대화 맥락에 넣을 수 있으므로 아무것도 출력하지 않는다.
# Gemini·Antigravity 는 JSON 응답을 기대하므로 빈 객체 "{}" 를 출력한다.
PRINT_EMPTY_JSON_AGENTS = {"gemini", "antigravity"}


def parse_agent(argv: list[str]) -> str:
    if "--agent" in argv:
        i = argv.index("--agent")
        if i + 1 < len(argv) and argv[i + 1]:
            return argv[i + 1]
    return "antigravity"


def extract_prompt(data: dict) -> str:
    """에이전트마다 다른 필드 이름을 흡수해 프롬프트를 꺼낸다."""
    prompt = data.get("prompt") or data.get("user_prompt") or data.get("lastUserInput") or ""
    if not prompt:
        # 일부 Gemini 버전: llm_request.messages 안에 들어온다
        messages = (data.get("llm_request") or {}).get("messages") or []
        users = [m for m in messages if isinstance(m, dict) and m.get("role") == "user"]
        if users:
            content = users[-1].get("content")
            if isinstance(content, str):
                prompt = content
            elif isinstance(content, list):
                prompt = "".join(p.get("text", "") for p in content if isinstance(p, dict))
    return prompt.strip() if isinstance(prompt, str) else ""


def project_root() -> Path:
    """이 파일은 <프로젝트 루트>/.agents/hooks/ 에 있으므로 루트를 파일 위치로 확정한다.

    병렬 작업대(git worktree) 안에서 실행됐다면 메인 프로젝트로 모아서 기록한다.
      .worktrees/<이름>/          (scripts/worktree-helper.ps1)
      .claude/worktrees/<이름>/   (claude --worktree)
    """
    root = Path(__file__).resolve().parents[2]
    parent = root.parent
    if parent.name == ".worktrees":
        return parent.parent
    if parent.name == "worktrees" and parent.parent.name == ".claude":
        return parent.parent.parent
    return root


def main() -> None:
    agent = parse_agent(sys.argv[1:])
    try:
        # Windows 콘솔 코드페이지(cp949)와 무관하게 한글을 보존하려고 바이트로 읽어 UTF-8 로 직접 해석한다
        raw = sys.stdin.buffer.read().decode("utf-8-sig", errors="replace")
        data = json.loads(raw) if raw.strip() else {}
        if not isinstance(data, dict):
            data = {}

        # Antigravity 는 한 요청에서 모델을 여러 번 호출하므로 첫 호출에서만 기록한다
        invocation = data.get("invocationNum")
        is_repeat_call = isinstance(invocation, int) and invocation > 1

        prompt = extract_prompt(data)
        if prompt and not is_repeat_call:
            session = str(data.get("session_id") or data.get("conversationId") or "unknown")[:8]
            now = datetime.now()
            log_dir = project_root() / "proc" / "archive" / "prompts"
            log_dir.mkdir(parents=True, exist_ok=True)
            with open(log_dir / f"{now:%Y-%m-%d}.md", "a", encoding="utf-8", newline="\n") as f:
                f.write(f"\n## {now:%H:%M:%S} | {agent} | session: {session}\n{prompt}\n")
    except Exception:
        pass  # 로깅 실패가 에이전트 실행을 방해하지 않도록 무시
    finally:
        if agent in PRINT_EMPTY_JSON_AGENTS:
            sys.stdout.write("{}")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
