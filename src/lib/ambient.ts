/** A very faint drifting constellation behind the whole page. It pauses when the tab is hidden and draws once when motion is reduced. */
export function mountAmbient(canvas: HTMLCanvasElement, reduced: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let W = 0, H = 0, raf = 0;
  const N = innerWidth < 720 ? 26 : 56;
  const pts = Array.from({ length: N }, (_, i) => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.00006 * (1 + (i % 3)), vy: (Math.random() - 0.5) * 0.00006 * (1 + (i % 3)), r: 0.8 + Math.random() * 1.2 }));
  const size = () => { W = innerWidth; H = innerHeight; canvas.width = W; canvas.height = H; };
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const L = Math.min(W, H) * 0.22;
    for (const p of pts) { p.x += p.vx * 16; p.y += p.vy * 16; if (p.x < 0 || p.x > 1) p.vx *= -1; if (p.y < 0 || p.y > 1) p.vy *= -1; }
    for (let i = 0; i < N; i++) {
      const a = pts[i]!;
      for (let j = i + 1; j < N; j++) {
        const b = pts[j]!, d = Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
        if (d < L) { ctx.strokeStyle = `rgba(255,255,255,${(1 - d / L) * 0.09})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x * W, a.y * H); ctx.lineTo(b.x * W, b.y * H); ctx.stroke(); }
      }
      ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.beginPath(); ctx.arc(a.x * W, a.y * H, a.r, 0, 7); ctx.fill();
    }
  };
  const loop = () => { draw(); raf = requestAnimationFrame(loop); };
  size(); draw();
  addEventListener("resize", () => { size(); draw(); });
  if (reduced) return;
  const sync = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) raf = requestAnimationFrame(loop); };
  document.addEventListener("visibilitychange", sync);
  sync();
}

/**
 * A drifting constellation inside every section except Home (Home has the brain). Sections are opaque so they can slide over
 * each other, which hides the page-wide canvas; each section therefore carries its own, behind its content. Only the
 * sections on screen are drawn, from one shared animation loop.
 */
interface Dot { x: number; y: number; vx: number; vy: number; r: number }
interface Layer { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; dots: Dot[]; w: number; h: number; visible: boolean }

export function mountSectionAmbient(reduced: boolean): void {
  const layers: Layer[] = [];
  const secs = document.querySelectorAll<HTMLElement>("#home-view > .section");
  const spawn = (l: Layer) => {
    const n = Math.min(90, Math.max(14, Math.round((l.w * l.h) / 26000)));
    l.dots = Array.from({ length: n }, (_, i) => { const s = 8 + (i % 3) * 7, a = Math.random() * 6.283; return { x: Math.random() * l.w, y: Math.random() * l.h, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 0.9 + Math.random() * 1.3 }; });
  };
  const draw = (l: Layer, dt: number) => {
    const { ctx, dots, w, h } = l;
    ctx.clearRect(0, 0, w, h);
    const L = Math.min(190, Math.max(120, w * 0.12));
    for (const p of dots) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
    }
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i] as Dot;
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j] as Dot, d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < L) { ctx.strokeStyle = `rgba(255,255,255,${(1 - d / L) * 0.14})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      ctx.fillStyle = "rgba(255,255,255,0.42)"; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 7); ctx.fill();
    }
  };
  const io = new IntersectionObserver((es) => { for (const e of es) { const l = layers.find((x) => x.canvas.parentElement === e.target); if (l) l.visible = e.isIntersecting; } }, { rootMargin: "100px" });
  const ro = new ResizeObserver((es) => {
    for (const e of es) {
      const l = layers.find((x) => x.canvas.parentElement === e.target);
      if (!l) continue;
      const w = Math.round((e.target as HTMLElement).offsetWidth), h = Math.round((e.target as HTMLElement).offsetHeight);
      if (w === l.w && h === l.h) continue;
      l.w = l.canvas.width = w; l.h = l.canvas.height = h;
      spawn(l); draw(l, 0);
    }
  });
  for (const sec of secs) {
    const canvas = document.createElement("canvas");
    canvas.className = "sec-bg"; canvas.setAttribute("aria-hidden", "true");
    sec.prepend(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) { canvas.remove(); continue; }
    layers.push({ canvas, ctx, dots: [], w: 0, h: 0, visible: false });
    io.observe(sec); ro.observe(sec);
  }
  if (reduced || !layers.length) return;
  let last = performance.now(), raf = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const l of layers) if (l.visible && l.w > 0 && l.canvas.offsetParent !== null) draw(l, dt);
    raf = requestAnimationFrame(loop);
  };
  const sync = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  document.addEventListener("visibilitychange", sync);
  sync();
}
