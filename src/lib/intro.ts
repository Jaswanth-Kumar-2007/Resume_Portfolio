/**
 * Opening animation: points drift into the outline of a brain, then neighbouring points connect one by one until it
 * is a network. It runs under the opening curtain (which lifts on its own CSS timer) and stops when it is done.
 */
export function playIntro(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  let s = 7;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const inside = (x: number, y: number) => {                       // x, y in -1..1: cerebrum, cerebellum, brainstem
    const cer = (x / 0.92) ** 2 + (y / 0.62) ** 2 < 1 && !(y > 0.25 && Math.abs(x + 0.05) < 0.012);
    const cb = ((x - 0.46) / 0.3) ** 2 + ((y - 0.62) / 0.2) ** 2 < 1;
    const st = Math.abs(x - 0.14) < 0.075 && y > 0.45 && y < 0.95;
    return cer || cb || st;
  };
  const N = 120;
  const pts: { tx: number; ty: number; sx: number; sy: number; r: number; d: number }[] = [];
  while (pts.length < N) {
    const x = rnd() * 2 - 1, y = rnd() * 2 - 1;
    if (!inside(x, y)) continue;
    const tx = W / 2 + x * W * 0.4, ty = H * 0.46 + y * H * 0.4;
    const a = rnd() * 6.28, d = 0.35 + rnd() * 0.5;
    pts.push({ tx, ty, sx: W / 2 + Math.cos(a) * W * d, sy: H / 2 + Math.sin(a) * H * d, r: 1.2 + rnd() * 2.2, d: rnd() });
  }
  const edges: [number, number, number][] = [];
  const L = W * 0.1;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const a = pts[i]!, b = pts[j]!, dd = Math.hypot(a.tx - b.tx, a.ty - b.ty);
    if (dd < L) edges.push([i, j, rnd() * 0.55]);                    // each line has its own start time
  }
  const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const t0 = performance.now();
  const frame = (now: number) => {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    const move = ease(t / 1.4), connect = (t - 0.9) / 1.3;
    const pos = pts.map((p) => ({ x: p.sx + (p.tx - p.sx) * move, y: p.sy + (p.ty - p.sy) * move }));
    for (const [i, j, at] of edges) {
      const k = Math.min(1, Math.max(0, (connect - at) / 0.35));
      if (k <= 0) continue;
      const a = pos[i]!, b = pos[j]!;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * k})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k); ctx.stroke();
    }
    pts.forEach((p, i) => {
      const q = pos[i]!, a = Math.min(1, t / 0.5 + p.d * 0.3), pulse = 1 + 0.25 * Math.sin(t * 5 + p.d * 20) * Math.min(1, connect + 0.3);
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, p.r * 5);
      g.addColorStop(0, `rgba(255,255,255,${0.7 * a})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, p.r * 5, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(q.x, q.y, p.r * pulse, 0, 7); ctx.fill();
    });
    if (t < 4.2) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
