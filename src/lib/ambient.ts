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
        if (d < L) { ctx.strokeStyle = `rgba(150,215,230,${(1 - d / L) * 0.09})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x * W, a.y * H); ctx.lineTo(b.x * W, b.y * H); ctx.stroke(); }
      }
      ctx.fillStyle = "rgba(170,225,240,0.28)"; ctx.beginPath(); ctx.arc(a.x * W, a.y * H, a.r, 0, 7); ctx.fill();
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
