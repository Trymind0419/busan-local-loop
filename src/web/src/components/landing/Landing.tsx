"use client";
// 소개 홈페이지 (/) — 시안 B(오너 승인 2026-12-08)를 Next.js로 옮김. 패키지 없이 sticky + 스크롤 진행률 + IntersectionObserver.
// 구간: ① 첫 화면(광안대교 불빛 → 액자) ② 문제(낱말이 진해짐) ③ 작동 방식(고정 휴대폰) ④ 배분(원 → 40:20:40 막대)
//       ⑤ 금고와 기록(플랫폼 인출 거절, devnet 거래) ⑥ 부산(해변 경로) ⑦ 데모 입구
// 숫자: 시연 숫자는 seed_data §4, 시장 숫자는 business_model.md의 출처 있는 값만.
import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { SplitBar, type SplitBarItem } from "../SplitBar";
import { Wordmark } from "../Wordmark";
import { startBay } from "./bay";
import "./landing.css";

// 휴대폰 ③ 영수증의 배분 막대 — 실제 영수증(SplitReceiptCard)과 같은 부품에 시드 값(30,000원 결제의 광고비 3,000원)을 넣는다.
const DEMO_SPLIT: SplitBarItem[] = [
  { role: "creator", label: "코스 제작자", amount: 1200 },
  { role: "points", label: "내 포인트", amount: 600, mine: true },
  { role: "platform", label: "플랫폼", amount: 1200 },
];

const STATEMENT =
  "숙박앱에 입점한 가게는 한 달 평균 199만 원을 광고에 씁니다. 그중 75%는 손님이 오든 안 오든 나가는 노출 광고입니다. 우리는 반대로 만들었습니다. 손님이 와서 결제해야만 광고비가 나갑니다.";

// 리허설 devnet 시연 2 결제 거래 (CURRENT_STATE.md, 2026-12-08 11:15~11:22): 30,000 → 3,000 → 1,200 / 600 / 1,200
const DEMO_TX = "2MHaCfvetbF7mrPB7k8HmJzUo3CPQnUEhxMycGDccF5fBaKrYYpR6vTR8FNzHK5ypbztDEFW6LxSD9PWGVN79Py3";
const DEMO_TX_URL = `https://explorer.solana.com/tx/${DEMO_TX}?cluster=devnet`;

// Antigravity가 public/art/에 넣는 그림. 없으면 불빛 캔버스·색 면 그대로 (깨지지 않음)
const ART = {
  hero: "/art/hero-course.webp",
  heroMobile: "/art/hero-course-mobile.webp",
  storeA: "/art/store-a.webp",
  storeB: "/art/store-b.webp",
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export function Landing() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
    const $$ = <T extends Element>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

    // ① 불빛 캔버스. 그림이 받아지면 그림으로 바꾸고 캔버스를 멈춘다.
    let stopBay: (() => void) | null = startBay($<HTMLCanvasElement>(".lp-stage canvas"), RM);
    const art = $<HTMLDivElement>(".lp-art");
    const heroSrc = window.matchMedia("(max-width: 720px) and (orientation: portrait)").matches ? ART.heroMobile : ART.hero;
    const img = new Image();
    img.onload = () => {
      art.style.backgroundImage = `url(${heroSrc})`;
      art.classList.add("is-on");
      window.setTimeout(() => {
        stopBay?.();
        stopBay = null;
      }, 900);
    };
    img.src = heroSrc;

    const words = $$<HTMLSpanElement>(".lp-words span");
    const how = $<HTMLElement>(".lp-how");
    const steps = $$<HTMLElement>(".lp-step");
    const screens = $$<HTMLElement>(".lp-screen");
    const orb = $<HTMLDivElement>(".lp-orb");
    const amts = $$<HTMLElement>(".lp-amt");
    const route = $<SVGPathElement>("#lp-route");
    const L = route.getTotalLength();
    route.style.strokeDasharray = String(L);
    route.style.strokeDashoffset = String(L);
    const stops = [$<SVGGElement>("#lp-st1"), $<SVGGElement>("#lp-st2"), $<SVGGElement>("#lp-st3")];
    let howIdx = 0;

    const H: Record<string, (p: number, el: HTMLElement) => void> = {
      hero(p, el) {
        if (RM) p = 0;
        const m = ease(clamp(p / 0.72));
        el.style.setProperty("--s", String(lerp(1, 0.84, m)));
        el.style.setProperty("--r", `${lerp(0, 40, m)}px`);
        el.style.setProperty("--o", String(clamp(1 - p * 2.6)));
        el.style.setProperty("--ty", `${-p * 150}px`);
        el.dataset.tone = m > 0.3 ? "light" : "dark";
      },
      statement(p) {
        const lit = RM ? words.length : clamp((p - 0.05) / 0.72) * words.length;
        for (let i = 0; i < words.length; i++) words[i].classList.toggle("is-lit", i < lit);
      },
      how(p, el) {
        const i = Math.min(2, Math.floor(clamp(p) * 3));
        el.style.setProperty("--p", String(clamp(p)));
        if (i !== howIdx) {
          howIdx = i;
          steps.forEach((s, k) => s.classList.toggle("is-on", k === i));
          screens.forEach((s, k) => s.classList.toggle("is-on", k === i));
        }
      },
      split(p, el) {
        if (RM) p = 1;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const m = ease(clamp((p - 0.1) / 0.42));
        orb.style.width = `${lerp(200, Math.min(940, vw - 48), m)}px`;
        orb.style.height = `${lerp(200, Math.min(440, vh * 0.46), m)}px`;
        orb.style.borderRadius = `${lerp(100, 28, m)}px`;
        orb.style.gap = `${lerp(6, 5, m)}px`;
        el.style.setProperty("--lo", String(clamp((p - 0.46) / 0.1)));
        const c = ease(clamp((p - 0.5) / 0.24));
        amts.forEach((a) => (a.textContent = `${Math.round(Number(a.dataset.to) * c).toLocaleString("ko-KR")}원`));
        el.style.setProperty("--fo", String(clamp((p - 0.72) / 0.1)));
        el.style.setProperty("--hy", `${-m * 8}px`);
      },
      busan(p) {
        if (RM) p = 1;
        const r = clamp((p - 0.12) / 0.5);
        route.style.strokeDashoffset = String(L * (1 - r));
        stops[0].classList.toggle("is-on", p > 0.1);
        stops[1].classList.toggle("is-on", r >= 0.98);
        stops[2].classList.toggle("is-on", p > 0.7);
      },
    };

    const scrollers = $$<HTMLElement>("[data-scroll]");
    const toned = $$<HTMLElement>("section[data-tone]");
    const nav = $<HTMLElement>(".lp-nav");
    const prog = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const d = r.height - window.innerHeight;
      return d > 0 ? clamp(-r.top / d) : clamp((window.innerHeight - r.top) / (window.innerHeight + r.height));
    };
    let ticking = false;
    const update = () => {
      ticking = false;
      for (const el of scrollers) H[el.dataset.scroll!]?.(prog(el), el);
      for (const el of toned) {
        const r = el.getBoundingClientRect();
        if (r.top <= 26 && r.bottom > 26) {
          nav.dataset.tone = el.dataset.tone;
          break;
        }
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    update();

    // ⑤ 금고 패널: 화면에 들어오면 플랫폼 키 버튼을 한 번 눌러 본다 → 거절
    const vp = $<HTMLElement>("#lp-vault-panel");
    const io = new IntersectionObserver(
      (e, o) => {
        if (e[0].isIntersecting) {
          vp.classList.add("is-play");
          o.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(vp);

    return () => {
      stopBay?.();
      img.onload = null;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
      io.disconnect();
    };
  }, []);

  return (
    <div className="lp" ref={rootRef}>
      <nav className="lp-nav" data-tone="dark" aria-label="주 메뉴">
        <div className="lp-nav-in">
          <a className="lp-logo" href="#top" aria-label="로컬 루프 처음으로">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <use href="#lp-sym" />
            </svg>
            <Wordmark className="lp-wordmark" height={15} />
          </a>
          <div className="lp-nav-links">
            <a href="#how">작동 방식</a>
            <a href="#split">배분</a>
            <a href="#busan">부산</a>
            <a className="lp-go" href="#demo">
              데모 열기
            </a>
          </div>
        </div>
      </nav>

      {/* ① 첫 화면 */}
      <section className="lp-hero" id="top" data-scroll="hero" data-tone="dark">
        <div className="lp-sticky">
          <div className="lp-stage">
            <canvas aria-hidden="true" />
            <div className="lp-art" aria-hidden="true" />
          </div>
          <div className="lp-hero-copy">
            <h1>
              손님이 결제할 때만
              <br />
              광고비가 나갑니다
            </h1>
            <p>광안리 코스를 따라 결제하면, 광고비가 한 거래 안에서 코스 제작자와 관광객, 플랫폼에게 나뉩니다.</p>
            <div className="lp-hero-cta">
              <a className="lp-btn-light" href="#demo">
                데모 열기
              </a>
              <a className="lp-btn-text" href="#how">
                작동 방식 보기
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ② 문제 */}
      <section className="lp-statement" data-scroll="statement" data-tone="light">
        <div className="lp-sticky">
          <div className="lp-wrap">
            <p className="lp-words">
              {STATEMENT.split(" ").map((w, i) => (
                <Fragment key={i}>
                  <span>{w}</span>{" "}
                </Fragment>
              ))}
            </p>
            <p className="lp-src">
              출처:{" "}
              <a href="https://supple.kr/news/cmu2382xn00a338t2lk0hjc04" target="_blank" rel="noopener noreferrer">
                서플, 2026년 9월 15일, 숙박앱 입점 업체 광고비 조사
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* ③ 작동 방식 */}
      <section className="lp-how" id="how" data-scroll="how" data-tone="light">
        <div className="lp-sticky">
          <div className="lp-wrap lp-how-grid">
            <div>
              <h2 className="lp-big">
                찍고, 승인하면
                <br />
                끝입니다
              </h2>
              <ol className="lp-steps">
                <li className="lp-step is-on">
                  <h3>
                    <i>1</i>코스를 고릅니다
                  </h3>
                  <p>부산 로컬 크리에이터가 만든 광안리 코스. 광고 예산이 남아 있는 가게만 추천에 나옵니다.</p>
                </li>
                <li className="lp-step">
                  <h3>
                    <i>2</i>가게 QR을 찍습니다
                  </h3>
                  <p>휴대폰 기본 카메라로 찍으면 지갑에 결제 내용이 뜹니다. 승인 한 번이면 됩니다.</p>
                </li>
                <li className="lp-step">
                  <h3>
                    <i>3</i>영수증이 바로 뜹니다
                  </h3>
                  <p>가게는 30,000원을 전액 받고, 광고비 3,000원이 같은 거래 안에서 나뉩니다.</p>
                </li>
              </ol>
            </div>
            <PhoneDemo />
          </div>
        </div>
      </section>

      {/* ④ 배분 */}
      <section className="lp-split" id="split" data-scroll="split" data-tone="dark">
        <div className="lp-sticky">
          <h2 className="lp-big">
            로고의 세 띠는
            <br />
            광고비가 나뉘는 비율입니다
          </h2>
          <div
            className="lp-orb"
            role="img"
            aria-label="광고비 3,000원 중 코스 제작자 1,200원 40퍼센트, 관광객 포인트 600원 20퍼센트, 플랫폼 1,200원 40퍼센트"
          >
            <div className="lp-band is-c">
              <span className="lp-who">
                코스 제작자<small>40%</small>
              </span>
              <span className="lp-amt lp-num" data-to="1200">
                0원
              </span>
            </div>
            <div className="lp-band is-t">
              <span className="lp-who">
                관광객 포인트<small>20%</small>
              </span>
              <span className="lp-amt lp-num" data-to="600">
                0원
              </span>
            </div>
            <div className="lp-band is-b">
              <span className="lp-who">
                플랫폼<small>40%</small>
              </span>
              <span className="lp-amt lp-num" data-to="1200">
                0원
              </span>
            </div>
          </div>
          <p className="lp-split-foot">
            결제 30,000원 기준. 가게는 <b>30,000원을 전액</b> 받고, 결제액의 10%인 광고비 3,000원은 가게가 미리 맡겨 둔 금고에서 나와 같은 거래 안에서
            나뉩니다.
          </p>
        </div>
      </section>

      {/* ⑤ 왜 솔라나: 금고와 기록 */}
      <section className="lp-trust" data-tone="light">
        <div className="lp-wrap">
          <h2 className="lp-big">
            돈은 가게 금고에,
            <br />
            기록은 모두에게
          </h2>
          <div className="lp-trust-grid">
            <div className="lp-panel" id="lp-vault-panel">
              <h3>플랫폼은 금고를 열 수 없습니다</h3>
              <p>광고비는 가게가 직접 맡기고 언제든 돌려받습니다. 플랫폼 운영 키로 꺼내려 하면 프로그램이 거절합니다.</p>
              <div className="lp-vault lp-num">
                <div className="lp-vault-top">
                  <span>광안리 파도 카페 광고비 금고</span>
                  <span>devnet</span>
                </div>
                <div className="lp-vault-amt">96,500원</div>
                <div className="lp-vault-row">
                  <button className="lp-try" type="button" tabIndex={-1} aria-hidden="true">
                    플랫폼 키로 꺼내기
                  </button>
                  <div className="lp-verdict">
                    <b>거절됨. 권한이 없습니다</b>
                    <span>오류 6006, 금고 96,500원 그대로</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="lp-panel">
              <h3>결제 한 건이 거래 한 건입니다</h3>
              <p>가게 수령, 광고비 차감, 세 갈래 배분이 하나의 거래로 남습니다. 누구나 탐색기에서 같은 숫자를 확인할 수 있습니다.</p>
              <div className="lp-tx lp-num">
                <div className="lp-tx-row">
                  <span>가게 수령</span>
                  <b>30,000원</b>
                </div>
                <div className="lp-tx-row">
                  <span>금고에서 나간 광고비</span>
                  <b>3,000원</b>
                </div>
                <div className="lp-tx-row">
                  <span>제작자, 포인트, 플랫폼</span>
                  <b>1,200원, 600원, 1,200원</b>
                </div>
                <div className="lp-tx-sig">
                  <span>
                    devnet 거래 {DEMO_TX.slice(0, 4)}…{DEMO_TX.slice(-4)}
                  </span>
                  <a href={DEMO_TX_URL} target="_blank" rel="noopener noreferrer">
                    탐색기에서 확인
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ⑥ 부산 */}
      <section className="lp-busan" id="busan" data-scroll="busan" data-tone="dark">
        <div className="lp-sticky">
          <div className="lp-wrap lp-busan-grid">
            <div>
              <h2 className="lp-big">
                광안리에서
                <br />
                시작합니다
              </h2>
              <p className="lp-lede">
                코스를 만든 사람, 코스를 따라 걷는 관광객, 길 위의 가게가 같은 거래 안에서 각자의 몫을 받습니다. 올해 1~9월 부산으로 바로 들어온 외국인 관광객은
                233만 명입니다.
              </p>
              <p className="lp-lede">광고 예산이 3,000원보다 적게 남은 가게는 추천에서 잠시 빠지고, 다시 채우면 돌아옵니다.</p>
              <p className="lp-src">
                출처:{" "}
                <a href="https://www.busan.com/view/busan/view.php?code=2026110616381758611" target="_blank" rel="noopener noreferrer">
                  부산일보, 2026년 11월 6일, 부산시 발표
                </a>
              </p>
            </div>
            <BusanMap />
          </div>
        </div>
      </section>

      {/* ⑦ 데모 입구 */}
      <section className="lp-demo" id="demo" data-tone="light">
        <div className="lp-wrap">
          <h2 className="lp-big">직접 결제해 보세요</h2>
          <p className="lp-lede">솔라나 devnet에서 실제로 돌아갑니다. 역할을 골라 들어가세요.</p>
          <div className="lp-tiles">
            <Link className="lp-tile is-main" href="/tourist">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="13" y="4" width="22" height="40" rx="5" />
                <path d="M21 38h6" />
              </svg>
              <b>관광객</b>
              <span>휴대폰으로 코스를 고르고, 가게 QR을 찍어 결제합니다.</span>
            </Link>
            <Link className="lp-tile" href="/merchant">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="8" width="40" height="26" rx="4" />
                <path d="M17 42h14M24 34v8" />
              </svg>
              <b>가게</b>
              <span>PC에서 주문 QR을 만들고 광고비 금고를 관리합니다.</span>
            </Link>
            <Link className="lp-tile" href="/creator">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="36" r="4" />
                <circle cx="37" cy="12" r="4" />
                <path d="M15 36h12a6 6 0 0 0 0-12h-6a6 6 0 0 1 0-12h12" />
              </svg>
              <b>코스 제작자</b>
              <span>내 코스로 생긴 예정 수익을 확인합니다.</span>
            </Link>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <p>
            로컬 루프는 부산 블록체인 해커톤 2026 출품작입니다. 솔라나 devnet에서 동작하는 테스트 버전이며, 결제 토큰은 1토큰을 1원으로 표시하는 테스트 토큰으로
            실제 돈이 아닙니다. 광안리 파도 카페와 광안리 등대 소품샵은 시연용 가상 가게입니다.
          </p>
          <p>숫자 출처: 서플(2026.9.15) 숙박앱 입점 업체 광고비 조사, 부산일보(2026.11.6) 부산시 외국인 관광객 발표.</p>
        </div>
      </footer>

      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <clipPath id="lp-sym-clip">
            <circle cx="50" cy="50" r="46" />
          </clipPath>
          <g id="lp-sym" clipPath="url(#lp-sym-clip)">
            <path fill="#F0694A" d="M-4 39.75C8.67 34.42 21.33 34.42 34 39.75S59.33 45.08 72 39.75S97.33 34.42 110 39.75L110 -10L-4 -10Z" />
            <path
              fill="#16A394"
              d="M-4 44.25C8.67 38.92 21.33 38.92 34 44.25S59.33 49.58 72 44.25S97.33 38.92 110 44.25L110 56.75C97.33 51.42 84.67 51.42 72 56.75S46.67 62.08 34 56.75S8.67 51.42 -4 56.75Z"
            />
            <path fill="#1559B8" d="M-4 61.25C8.67 55.92 21.33 55.92 34 61.25S59.33 66.58 72 61.25S97.33 55.92 110 61.25L110 110L-4 110Z" />
          </g>
        </defs>
      </svg>
    </div>
  );
}

/** ③의 고정 휴대폰: 관광객 화면 세 장(코스 선택 → 결제 → 영수증)을 고정 데이터로 그린 것 */
function PhoneDemo() {
  const thumbA = { backgroundImage: `url(${ART.storeA}), linear-gradient(140deg, #2E73D0, #174E9E)` };
  const thumbB = { backgroundImage: `url(${ART.storeB}), linear-gradient(140deg, #F08A64, #D9643F)` };
  return (
    <div className="lp-phone" aria-label="관광객 휴대폰 화면 예시">
      <div className="lp-screen is-on">
        <div className="lp-m-hero">
          <svg viewBox="0 0 280 200" aria-hidden="true">
            <defs>
              <linearGradient id="lp-lg" x1="0" x2="1">
                <stop offset="0" stopColor="#FF8F70" />
                <stop offset=".5" stopColor="#45D9C5" />
                <stop offset="1" stopColor="#6AA6FF" />
              </linearGradient>
            </defs>
            <g fill="none" stroke="url(#lp-lg)" strokeLinecap="round" strokeWidth="2.2" strokeDasharray="0 6">
              <path d="M-4 112H284" />
              <path d="M92 40V122M100 40V122M180 40V122M188 40V122" />
              <path d="M96 40Q140 150 184 40" />
              <path d="M96 40Q60 104 -4 108" />
              <path d="M184 40Q220 104 284 108" />
            </g>
            <g fill="url(#lp-lg)" opacity=".25">
              <rect x="0" y="134" width="280" height="2" />
              <rect x="40" y="142" width="200" height="1.5" />
            </g>
          </svg>
          <div className="lp-m-hero-t">
            <b>광안리 로컬 오션뷰 코스</b>
            <span>광안리 로컬 가이드의 코스, 가게 2곳</span>
          </div>
        </div>
        <div className="lp-m-body">
          <div className="lp-m-label">들를 가게</div>
          <div className="lp-m-stop">
            <i>1</i>
            <span className="lp-m-th" style={thumbA} />
            <div>
              <b>광안리 파도 카페</b>
              <span>식음료</span>
            </div>
          </div>
          <div className="lp-m-stop">
            <i>2</i>
            <span className="lp-m-th is-b" style={thumbB} />
            <div>
              <b>광안리 등대 소품샵</b>
              <span>여가, 기념품</span>
            </div>
          </div>
          <div className="lp-m-note">결제액의 2%가 포인트로 쌓여요</div>
        </div>
        <div className="lp-m-btn">이 코스로 여행하기</div>
      </div>

      <div className="lp-screen">
        <div className="lp-m-top">결제</div>
        <div className="lp-m-body">
          <div className="lp-m-merchant">
            <span className="lp-m-th is-sm" style={thumbA} />
            <div>
              <b>광안리 파도 카페</b>
              <span className="lp-num">주문 310000</span>
            </div>
          </div>
          <div className="lp-m-amt lp-num">
            30,000<small>원</small>
          </div>
          <div className="lp-m-ttl">
            <i />
          </div>
          <dl className="lp-m-eff lp-num">
            <div>
              <dt>가게가 받는 돈</dt>
              <dd>30,000원 전액</dd>
            </div>
            <div>
              <dt>광고비에서 나뉘는 돈</dt>
              <dd>3,000원</dd>
            </div>
            <div>
              <dt>내 포인트</dt>
              <dd className="is-t">+600P</dd>
            </div>
          </dl>
          <div className="lp-m-course">
            <span>광안리 로컬 오션뷰 코스로 결제</span>
            <u>코스 해제</u>
          </div>
        </div>
        <div className="lp-m-btn">30,000원 결제</div>
      </div>

      <div className="lp-screen is-s2">
        <div className="lp-m-done">
          <span className="lp-ok">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.2 4.2L19 7" />
            </svg>
          </span>
          <b>결제 완료</b>
          <span>솔라나 기록으로 확인했어요</span>
        </div>
        <div className="lp-m-receipt lp-num">
          <div className="lp-m-row">
            <span>가게 수령</span>
            <b>30,000원</b>
          </div>
          <div className="lp-m-sub">광고비 3,000원이 이렇게 나뉘었어요</div>
          <SplitBar className="lp-sbar" items={DEMO_SPLIT} />
          <div className="lp-m-row is-s">
            <span>방문</span>
            <b>첫 방문</b>
          </div>
          <div className="lp-m-row is-s2r">
            <span>금고에 남은 광고비</span>
            <b>97,000원</b>
          </div>
        </div>
        <div className="lp-m-link">탐색기에서 거래 확인</div>
        <div className="lp-m-btn is-quiet">코스로 돌아가기</div>
      </div>
    </div>
  );
}

/** ⑥의 광안리 해변 그림: 직접 그린 광안대교 불빛 선, 해변을 따라 그려지는 코스 경로, 가게 둘과 제작자 */
function BusanMap() {
  return (
    <svg className="lp-map" viewBox="0 0 600 470" role="img" aria-label="광안리 해변을 따라 이어진 코스 그림: 1 광안리 파도 카페, 2 광안리 등대 소품샵, 코스 제작 광안리 로컬 가이드">
      <defs>
        <linearGradient id="lp-bridgeG" x1="0" x2="1">
          <stop offset="0" stopColor="#FF8F70" />
          <stop offset=".5" stopColor="#45D9C5" />
          <stop offset="1" stopColor="#6AA6FF" />
        </linearGradient>
        <linearGradient id="lp-landG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#10223F" />
          <stop offset="1" stopColor="#040B18" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="lp-seaG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#040B18" stopOpacity="0" />
          <stop offset="1" stopColor="#0B1E3A" />
        </linearGradient>
      </defs>
      <path d="M0 60H600V300Q300 222 0 300Z" fill="url(#lp-seaG)" />
      <path d="M0 300Q300 222 600 300V470H0Z" fill="url(#lp-landG)" />
      <path d="M0 300Q300 222 600 300" fill="none" stroke="#E9D9B8" strokeOpacity=".35" strokeWidth="2" />
      <g fill="none" stroke="url(#lp-bridgeG)" strokeLinecap="round" strokeWidth="3" strokeDasharray="0 7">
        <path d="M-10 150H610" />
        <path d="M210 56V176M220 56V176M380 56V176M390 56V176" />
        <path d="M215 56Q300 176 385 56" />
        <path d="M215 56Q150 132 -10 140" />
        <path d="M385 56Q450 132 610 140" />
      </g>
      <g fill="url(#lp-bridgeG)" opacity=".18">
        <rect x="40" y="186" width="520" height="2" />
        <rect x="110" y="196" width="380" height="1.5" />
        <rect x="190" y="205" width="220" height="1.2" />
      </g>
      <text x="300" y="34" textAnchor="middle" fontSize="13" fill="#8392A8">
        광안대교
      </text>
      <path id="lp-route" d="M128 322Q300 264 474 318" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <g className="lp-stop" id="lp-st1">
        <circle cx="128" cy="322" r="15" fill="#fff" />
        <text x="128" y="327" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0E2440">
          1
        </text>
        <text x="128" y="362" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">
          광안리 파도 카페
        </text>
        <text x="128" y="383" textAnchor="middle" fontSize="13" fill="#8FA2BD">
          식음료
        </text>
      </g>
      <g className="lp-stop" id="lp-st2">
        <circle cx="474" cy="318" r="15" fill="#fff" />
        <text x="474" y="323" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0E2440">
          2
        </text>
        <text x="474" y="358" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">
          광안리 등대 소품샵
        </text>
        <text x="474" y="379" textAnchor="middle" fontSize="13" fill="#8FA2BD">
          여가, 기념품
        </text>
      </g>
      <g className="lp-stop" id="lp-st3">
        <rect x="196" y="418" width="208" height="34" rx="17" fill="#F0694A" />
        <text x="300" y="440" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#fff">
          코스 제작: 광안리 로컬 가이드
        </text>
      </g>
    </svg>
  );
}
