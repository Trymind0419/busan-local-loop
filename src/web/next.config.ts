import path from "node:path";
import type { NextConfig } from "next";

// src/web 에서 실행된다. ../shared(3a 공용 코드)와 ../node_modules(bun workspaces)를 같이 묶어야 하므로
// Turbopack·파일 추적의 기준 폴더를 src/ 로 둔다.
const srcRoot = path.resolve(process.cwd(), "..");

const config: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // next dev가 src/web/AGENTS.md를 만들지 않게 한다 (협업 규칙은 저장소 루트 AGENTS.md 하나).
  agentRules: false,
  turbopack: { root: srcRoot },
  outputFileTracingRoot: srcRoot,
  // CJS 패키지 — 서버에서는 번들하지 않고 Node가 그대로 읽는다.
  serverExternalPackages: ["@anchor-lang/core"],
  // 휴대폰 시험용 HTTPS 터널(cloudflared quick tunnel)에서 dev 서버의 /_next 자원을 받게 한다.
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default config;
