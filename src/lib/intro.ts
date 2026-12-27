/**
 * Opening animation: the real brain's side view assembles as a glowing network. Points drift in from all around, settle on
 * the surface of the cortex (creases first, so the folds read), join up with their neighbours, and a bright scan line
 * rises through the brain, the same scan the 3D brain uses when it appears. Runs under the opening curtain.
 */
import { brainCloud, fetchBrainData, type BrainCloud } from "../brain/data";

export function playIntro(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const t0 = performance.now();

  void fetchBrainData().then((data) => {
    const cloud: BrainCloud = brainCloud(data, 0.052);
    const n = cloud.x.length;
    const scale = Math.min((W * 0.8) / 2.7, (H * 0.6) / 1.9);
    const cx = W / 2, cy = H * 0.5;
    const tx = new Float32Array(n), ty = new Float32Array(n), sx = new Float32Array(n), sy = new Float32Array(n), r = new Float32Array(n), delay = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      tx[i] = cx + (cloud.x[i] as number) * scale; ty[i] = cy + ((cloud.y[i] as number) + 0.05) * scale;
      const a = rnd() * 6.283, d = 0.5 + rnd() * 0.7;
      sx[i] = cx + Math.cos(a) * W * d * 0.6; sy[i] = cy + Math.sin(a) * H * d * 0.7;
      r[i] = (cloud.key[i] ? 1.5 : 1.0) + rnd() * 0.7; delay[i] = rnd() * 0.5;
    }
    const px = new Float32Array(n), py = new Float32Array(n);
    let minY = 1e9, maxY = -1e9;
    for (let i = 0; i < n; i++) { minY = Math.min(minY, ty[i] as number); maxY = Math.max(maxY, ty[i] as number); }

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const m = ease((t - (delay[i] as number)) / 1.5);
        px[i] = (sx[i] as number) + ((tx[i] as number) - (sx[i] as number)) * m;
        py[i] = (sy[i] as number) + ((ty[i] as number) - (sy[i] as number)) * m;
      }
      const scan = maxY - ((t - 1.0) / 2.2) * (maxY - minY + 40) ;            // the scan rises from the bottom of the brain
      const link = ease((t - 0.9) / 1.2);
      ctx.lineWidth = 0.7; ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(255,255,255,${0.26 * link})`;
      ctx.beginPath();
      for (const [a, b] of cloud.edges) { ctx.moveTo(px[a] as number, py[a] as number); ctx.lineTo(px[b] as number, py[b] as number); }
      ctx.stroke();
      // lines the scan has just passed glow
      if (t > 1.0) {
        ctx.strokeStyle = `rgba(255,255,255,${0.55 * link})`; ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [a, b] of cloud.edges) { const yy = py[a] as number; if (Math.abs(yy - scan) < 16) { ctx.moveTo(px[a] as number, yy); ctx.lineTo(px[b] as number, py[b] as number); } }
        ctx.stroke();
      }
      for (let i = 0; i < n; i++) {
        const a = Math.min(1, t / 0.5);
        const lit = Math.max(0, 1 - Math.abs((py[i] as number) - scan) / 26);
        ctx.fillStyle = `rgba(255,255,255,${(0.55 + 0.45 * lit) * a})`;
        ctx.beginPath(); ctx.arc(px[i] as number, py[i] as number, (r[i] as number) * (1 + lit * 0.9), 0, 6.283); ctx.fill();
        if (lit > 0.35) { ctx.fillStyle = `rgba(255,255,255,${0.12 * lit})`; ctx.beginPath(); ctx.arc(px[i] as number, py[i] as number, (r[i] as number) * 5, 0, 6.283); ctx.fill(); }
      }
      if (t < 4.2) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }).catch(() => { /* the curtain still lifts; the 3D brain has its own fallback */ });
}
