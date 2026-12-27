/**
 * Opening animation: a side view of a brain draws itself as a network. Points start scattered, glide onto the outline of
 * the cerebrum, cerebellum and brainstem, then the outline and the folds (central sulcus, lateral fissure, gyri) are
 * traced and connected line by line. Runs under the opening curtain and stops by itself.
 */
type V = [number, number];

function spline(pts: V[], closed: boolean, per = 10): V[] {            // Catmull-Rom through the control points
  const out: V[] = [], n = pts.length;
  const at = (i: number) => pts[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))] as V;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k]! + (p2[k]! - p0[k]!) * t + (2 * p0[k]! - 5 * p1[k]! + 4 * p2[k]! - p3[k]!) * t2 + (3 * p1[k]! - 3 * p2[k]! - p0[k]! + p3[k]!) * t3)) as V);
    }
  }
  if (!closed) out.push(pts[n - 1] as V);
  return out;
}

export function playIntro(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // coordinates: x -1 (front) .. 1 (back), y -1 (top) .. 1 (bottom)
  const outline = spline([[-0.96, 0.04], [-0.9, -0.22], [-0.7, -0.5], [-0.4, -0.68], [-0.02, -0.76], [0.38, -0.7], [0.72, -0.5], [0.92, -0.2], [0.96, 0.1], [0.84, 0.3], [0.62, 0.34], [0.4, 0.36], [0.2, 0.5], [-0.05, 0.54], [-0.3, 0.46], [-0.52, 0.34], [-0.72, 0.3], [-0.9, 0.22]], true, 9);
  const lines: V[][] = [
    outline,
    spline([[0.5, 0.4], [0.62, 0.62], [0.82, 0.66], [0.98, 0.54], [0.92, 0.38]], false, 8),                    // cerebellum
    spline([[0.62, 0.48], [0.76, 0.5], [0.9, 0.46]], false, 6), spline([[0.58, 0.56], [0.76, 0.6], [0.94, 0.54]], false, 6),
    spline([[0.22, 0.5], [0.28, 0.72], [0.34, 0.94]], false, 8), spline([[0.36, 0.44], [0.44, 0.7], [0.5, 0.92]], false, 8),   // brainstem
    spline([[0.04, -0.75], [0.12, -0.5], [0.04, -0.24], [0.14, 0.0], [0.1, 0.2]], false, 9),                    // central sulcus
    spline([[-0.58, 0.3], [-0.3, 0.14], [0.0, 0.1], [0.32, 0.0], [0.6, -0.08]], false, 9),                      // lateral fissure
    spline([[-0.82, -0.3], [-0.62, -0.12], [-0.5, -0.36], [-0.3, -0.18], [-0.16, -0.4], [-0.06, -0.22]], false, 8),
    spline([[0.3, -0.66], [0.26, -0.4], [0.42, -0.28], [0.46, -0.06], [0.62, 0.0]], false, 8),
    spline([[0.7, -0.4], [0.58, -0.22], [0.72, -0.06], [0.84, 0.1]], false, 8),
    spline([[-0.7, 0.0], [-0.5, 0.06], [-0.4, -0.08], [-0.2, 0.0]], false, 8),
    spline([[0.0, 0.34], [0.2, 0.26], [0.34, 0.14], [0.5, 0.2]], false, 8),
  ];
  const X = (x: number) => W / 2 + x * W * 0.4, Y = (y: number) => H * 0.46 + y * H * 0.38;
  const nodes: { tx: number; ty: number; sx: number; sy: number; r: number; line: number; k: number; key: boolean }[] = [];
  lines.forEach((ln, li) => ln.forEach((p, k) => {
    if (k % 2) return;                                            // every other sample becomes a node; the lines still follow the curve
    const a = rnd() * 6.28, d = 0.45 + rnd() * 0.5;
    nodes.push({ tx: X(p[0]), ty: Y(p[1]), sx: W / 2 + Math.cos(a) * W * d, sy: H / 2 + Math.sin(a) * H * d, r: 1.1 + rnd() * 1.6, line: li, k, key: rnd() < 0.12 });
  }));
  const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const t0 = performance.now();
  const frame = (now: number) => {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    const move = ease(t / 1.2);
    ctx.lineJoin = "round";
    lines.forEach((ln, li) => {                                    // trace each curve in turn, outline first
      const start = 0.7 + li * 0.1, prog = Math.min(1, Math.max(0, (t - start) / 0.75));
      if (prog <= 0) return;
      const upto = Math.floor(ln.length * prog);
      ctx.beginPath();
      ln.slice(0, Math.max(2, upto)).forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      ctx.strokeStyle = `rgba(255,255,255,${li === 0 ? 0.85 : 0.5})`; ctx.lineWidth = li === 0 ? 1.6 : 1.1; ctx.shadowColor = "#fff"; ctx.shadowBlur = li === 0 ? 8 : 4; ctx.stroke(); ctx.shadowBlur = 0;
    });
    for (const n of nodes) {
      const x = n.sx + (n.tx - n.sx) * move, y = n.sy + (n.ty - n.sy) * move;
      const a = Math.min(1, t / 0.4), pulse = 1 + (n.key ? 0.5 : 0.15) * Math.sin(t * 5 + n.k);
      const g = ctx.createRadialGradient(x, y, 0, x, y, n.r * (n.key ? 7 : 4.5));
      g.addColorStop(0, `rgba(255,255,255,${(n.key ? 0.75 : 0.5) * a})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, n.r * (n.key ? 7 : 4.5), 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(x, y, n.r * pulse * (n.key ? 1.4 : 1), 0, 7); ctx.fill();
    }
    if (t < 4.2) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
