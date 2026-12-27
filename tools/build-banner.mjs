/**
 * Draws docs/banner.svg: the README banner. The brain is the real model (public/Assets/brain.bin) in side view, drawn as a
 * point network, so the banner and the site show the same brain.  Run: node tools/build-banner.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const buf = readFileSync(new URL("../public/Assets/brain.bin", import.meta.url));
const n = buf.readUInt32LE(0), idxCount = buf.readUInt32LE(4);
const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = buf.readFloatLE(8 + i * 4);
const fold = new Float32Array(n); const fo = 8 + n * 12; for (let i = 0; i < n; i++) fold[i] = buf[fo + i] / 255;
void idxCount;

// same sampling as src/brain/data.ts brainCloud()
const cell = 0.046, best = new Map();
for (let i = 0; i < n; i++) {
  if (pos[i * 3] < -0.04) continue;
  const k = `${Math.round(-pos[i * 3 + 2] / cell)},${Math.round(-pos[i * 3 + 1] / cell)}`, cur = best.get(k);
  if (cur === undefined || fold[i] < fold[cur]) best.set(k, i);
}
const picked = [...best.values()];
const X = picked.map((v) => -pos[v * 3 + 2]), Y = picked.map((v) => -pos[v * 3 + 1]), K = picked.map((v) => fold[v] < 0.3);
const grid = new Map();
picked.forEach((_, i) => { const g = `${Math.floor(X[i] / (cell * 2))},${Math.floor(Y[i] / (cell * 2))}`; (grid.get(g) ?? grid.set(g, []).get(g)).push(i); });
const edges = [], seen = new Set();
picked.forEach((_, i) => {
  const gx = Math.floor(X[i] / (cell * 2)), gy = Math.floor(Y[i] / (cell * 2)), near = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${gx + a},${gy + b}`) ?? []) {
    if (j <= i) continue; const d = Math.hypot(X[i] - X[j], Y[i] - Y[j]); if (d < cell * 1.9) near.push([d, j]);
  }
  near.sort((p, q) => p[0] - q[0]);
  for (const [, j] of near.slice(0, 3)) { const k = i * 100003 + j; if (!seen.has(k)) { seen.add(k); edges.push([i, j]); } }
});

const scale = 120, ox = 925, oy = 158;                                   // brain placed on the right of a 1200x320 banner
const sx = (x) => (ox + x * scale).toFixed(1), sy = (y) => (oy + (y + 0.05) * scale).toFixed(1);
const lines = edges.map(([a, b]) => `M${sx(X[a])} ${sy(Y[a])}L${sx(X[b])} ${sy(Y[b])}`).join("");
const dots = picked.map((_, i) => `<circle cx="${sx(X[i])}" cy="${sy(Y[i])}" r="${K[i] ? 2.1 : 1.3}"/>`).join("");
const glowDots = picked.map((_, i) => (K[i] && i % 5 === 0 ? `<circle cx="${sx(X[i])}" cy="${sy(Y[i])}" r="5"/>` : "")).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="320" viewBox="0 0 1200 320" role="img" aria-labelledby="t d">
  <title id="t">Jaswanth Kumar, Full Stack AI Developer</title>
  <desc id="d">Portfolio banner: the real 3D brain model of the site in side view, drawn as a glowing point network on black.</desc>
  <defs>
    <radialGradient id="glow" cx="77%" cy="50%" r="45%"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#fff" fill-opacity=".08"/></pattern>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>
  <rect width="1200" height="320" rx="18" fill="#000"/>
  <rect width="1200" height="320" rx="18" fill="url(#dots)"/>
  <rect width="1200" height="320" rx="18" fill="url(#glow)"/>
  <rect x=".5" y=".5" width="1199" height="319" rx="17.5" fill="none" stroke="#fff" stroke-opacity=".16"/>
  <g fill="#fff" fill-opacity=".35" filter="url(#soft)">${glowDots}</g>
  <path d="${lines}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".7" stroke-linecap="round"/>
  <g fill="#fff" fill-opacity=".92">${dots}</g>
  <g font-family="Inter, 'Segoe UI', Helvetica, Arial, sans-serif" fill="#fff">
    <text x="64" y="104" font-size="18" letter-spacing="5" fill-opacity=".55">PORTFOLIO · 2026</text>
    <text x="62" y="176" font-size="68" font-weight="700" letter-spacing="-2">Jaswanth Kumar</text>
    <text x="64" y="222" font-size="26" fill-opacity=".85">Full Stack AI Developer</text>
    <text x="64" y="264" font-size="16" fill-opacity=".5">B.Tech · Data Science &amp; AI · IIT Bhilai</text>
  </g>
</svg>
`;
writeFileSync(new URL("../docs/banner.svg", import.meta.url), svg);
console.log({ points: picked.length, edges: edges.length, bytes: svg.length });
