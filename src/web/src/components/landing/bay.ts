// 소개 홈페이지 첫 화면의 광안대교 불빛 (시안 B 캔버스를 그대로 옮김).
// 다리 상판·주탑·주케이블을 점 불빛으로 찍고, 노을 → 물빛 → 바다 색이 천천히 다리를 따라 흐른다. 물에 비친 불빛도 흔들린다.
// 화면 밖이거나 탭이 숨으면 멈춘다. 움직임 줄이기 설정이면 한 장만 그린다.

type Pt = { x: number; y: number; k: number; ph: number };
type Sky = { x: number; y: number; a: number };

const COL: [number, number, number][] = [
  [255, 143, 112],
  [69, 217, 197],
  [106, 166, 255],
];

export function startBay(c: HTMLCanvasElement, reduced: boolean): () => void {
  const x = c.getContext("2d");
  if (!x) return () => {};
  let W = 0;
  let H = 0;
  let pts: Pt[] = [];
  let sky: Sky[] = [];
  let hz = 0;
  let run = true;
  let raf = 0;

  function build() {
    const d = Math.min(2, window.devicePixelRatio || 1);
    W = c.clientWidth;
    H = c.clientHeight;
    c.width = W * d;
    c.height = H * d;
    x!.setTransform(d, 0, 0, d, 0, 0);
    pts = [];
    sky = [];
    hz = H * 0.8;
    const deck = hz - H * 0.045;
    const t1 = W * 0.33;
    const t2 = W * 0.67;
    const top = hz - H * 0.23;
    const aL = -W * 0.02;
    const aR = W * 1.02;
    const add = (px: number, py: number, k: number) => pts.push({ x: px, y: py, k, ph: Math.random() * 6.283 });
    for (let px = -8; px < W + 8; px += 9) add(px, deck, 1);
    for (let px = -8; px < W + 8; px += 12) add(px, deck + 7, 0.45);
    for (const tx of [t1, t2]) {
      for (let py = top; py < deck + H * 0.04; py += 7) {
        add(tx - 6, py, 0.9);
        add(tx + 6, py, 0.9);
      }
    }
    for (let u = 0; u <= 1.0001; u += 0.011) add(t1 + (t2 - t1) * u, top + (deck - 6 - top) * 4 * u * (1 - u), 1);
    for (let u = 0; u <= 1.0001; u += 0.018) {
      const py = top + (deck - 4 - top) * (1 - (1 - u) * (1 - u));
      add(t1 + (aL - t1) * u, py, 1);
      add(t2 + (aR - t2) * u, py, 1);
    }
    for (let i = 0; i < W / 5; i++) sky.push({ x: Math.random() * W, y: hz - 2 - Math.pow(Math.random(), 3) * H * 0.07, a: 0.12 + Math.random() * 0.3 });
  }

  function draw(now: number) {
    if (W < 1 || H < 1) return; // 레이아웃 전(폭 0)에는 그리지 않는다 — 0으로 나누면 색 번호가 NaN이 된다
    const t = now / 1000;
    let g = x!.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, "#02060F");
    g.addColorStop(0.72, "#091830");
    g.addColorStop(1, "#152846");
    x!.fillStyle = g;
    x!.fillRect(0, 0, W, hz);
    g = x!.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, "#0A182D");
    g.addColorStop(1, "#01040A");
    x!.fillStyle = g;
    x!.fillRect(0, hz, W, H - hz);
    for (const k of sky) {
      x!.fillStyle = `rgba(255,212,168,${k.a})`;
      x!.fillRect(k.x, k.y, 1.3, 1.3);
    }
    x!.globalCompositeOperation = "lighter";
    const wave = t * 0.22;
    for (const p of pts) {
      const v = (p.x / W) * 2.2 - wave;
      const fl = Math.floor(v);
      const f = v - fl;
      const ci = ((fl % 3) + 3) % 3;
      const a = COL[ci];
      const b = COL[(ci + 1) % 3];
      const r = Math.round(255 * 0.18 + (a[0] + (b[0] - a[0]) * f) * 0.82);
      const gg = Math.round(255 * 0.18 + (a[1] + (b[1] - a[1]) * f) * 0.82);
      const bb = Math.round(255 * 0.18 + (a[2] + (b[2] - a[2]) * f) * 0.82);
      const al = p.k * (0.62 + 0.38 * Math.sin(t * 1.8 + p.ph));
      x!.fillStyle = `rgba(${r},${gg},${bb},${al * 0.07})`;
      x!.beginPath();
      x!.arc(p.x, p.y, 9, 0, 6.283);
      x!.fill();
      x!.fillStyle = `rgba(${r},${gg},${bb},${al * 0.2})`;
      x!.beginPath();
      x!.arc(p.x, p.y, 3.6, 0, 6.283);
      x!.fill();
      x!.fillStyle = `rgba(${r},${gg},${bb},${al})`;
      x!.beginPath();
      x!.arc(p.x, p.y, 1.15, 0, 6.283);
      x!.fill();
      const ry = hz + (hz - p.y) * 0.82;
      if (ry < H) {
        const jx = Math.sin(t * 1.4 + p.y * 0.09 + p.x * 0.013) * 2.4;
        x!.fillStyle = `rgba(${r},${gg},${bb},${al * 0.2})`;
        x!.fillRect(p.x + jx - 0.8, ry - 2, 1.6, 4 + (ry - hz) * 0.035);
      }
    }
    x!.globalCompositeOperation = "source-over";
  }

  function loop(now: number) {
    try {
      draw(now);
    } finally {
      if (run && !reduced) raf = requestAnimationFrame(loop);
    }
  }
  function start() {
    if (!run) {
      run = true;
      raf = requestAnimationFrame(loop);
    }
  }
  function stop() {
    run = false;
    cancelAnimationFrame(raf);
  }

  build();
  draw(performance.now()); // 첫 장은 바로 그린다 (rAF가 늦거나 멈춘 탭에서도 빈 화면이 아니게)
  raf = requestAnimationFrame(loop);
  const ro = new ResizeObserver(() => {
    build();
    draw(performance.now());
  });
  ro.observe(c);
  const io = new IntersectionObserver((e) => (e[0].isIntersecting ? start() : stop()));
  io.observe(c);
  const onVis = () => {
    if (!document.hidden) {
      build();
      start();
    }
  };
  document.addEventListener("visibilitychange", onVis);

  return () => {
    stop();
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
  };
}
