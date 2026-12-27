/**
 * One-off tool: turns the "brain" object of tools/head_0.obj into public/Assets/brain.bin, the mesh the landing page renders.
 * Source model: "Brain and Skull" (a hand-made model built over the author's own MRI data), CC0 / public domain,
 * https://opengameart.org/content/brain-and-skull . Steps: weld, Catmull-Clark subdivide twice, normalise to the scene's units,
 * compute a per-vertex "fold" value (dark in crevices, bright on crests) and pack it.
 * Run: node tools/build-brain-model.mjs
 * File layout (little endian): u32 vertexCount, u32 indexCount, f32 positions[3n], u8 fold[n] (padded to 4), u16 indices[indexCount].
 */
import { readFileSync, writeFileSync } from "node:fs";

const src = readFileSync(new URL("./head_0.obj", import.meta.url), "utf8").split(/\r?\n/);
const V = []; const F = []; let cur = "";
for (const l of src) {
  const p = l.trim().split(/\s+/);
  if (p[0] === "v") V.push([+p[1], +p[2], +p[3]]);
  else if (p[0] === "o") cur = p[1];
  else if (p[0] === "f" && cur === "brain") F.push(p.slice(1).map((x) => +x.split("/")[0] - 1));
}
// weld duplicate positions and drop unused vertices
const key = (v) => v.map((c) => Math.round(c * 1e3)).join(",");
let pos = []; const map = new Map(); const remap = new Map();
let faces = F.map((f) => f.map((i) => {
  if (remap.has(i)) return remap.get(i);
  const k = key(V[i]); let id = map.get(k);
  if (id === undefined) { id = pos.length; pos.push([...V[i]]); map.set(k, id); }
  remap.set(i, id); return id;
})).map((f) => f.filter((v, i) => v !== f[(i + 1) % f.length])).filter((f) => f.length >= 3);

function catmullClark(P, Fs) {
  const fp = Fs.map((f) => { const a = [0, 0, 0]; for (const i of f) for (let k = 0; k < 3; k++) a[k] += P[i][k] / f.length; return a; });
  const ek = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const edges = new Map();
  Fs.forEach((f, fi) => f.forEach((v, i) => { const w = f[(i + 1) % f.length], k = ek(v, w); const e = edges.get(k) ?? { a: Math.min(v, w), b: Math.max(v, w), faces: [] }; e.faces.push(fi); edges.set(k, e); }));
  const out = P.map((p) => [...p]); const edgePt = new Map();
  const vFaces = P.map(() => []); const vEdges = P.map(() => []);
  Fs.forEach((f, fi) => f.forEach((v) => vFaces[v].push(fi)));
  for (const [k, e] of edges) {
    const A = P[e.a], B = P[e.b]; let q;
    if (e.faces.length === 2) q = [0, 1, 2].map((c) => (A[c] + B[c] + fp[e.faces[0]][c] + fp[e.faces[1]][c]) / 4);
    else q = [0, 1, 2].map((c) => (A[c] + B[c]) / 2);
    edgePt.set(k, out.length); out.push(q);
    vEdges[e.a].push(e); vEdges[e.b].push(e);
  }
  const fpIdx = fp.map((p) => { out.push(p); return out.length - 1; });
  P.forEach((p, v) => {
    const n = vFaces[v].length, bnd = vEdges[v].filter((e) => e.faces.length === 1);
    if (bnd.length >= 2) { const o = [0, 0, 0]; for (let c = 0; c < 3; c++) { let s = p[c] * 6; for (const e of bnd.slice(0, 2)) s += P[e.a === v ? e.b : e.a][c]; o[c] = s / 8; } out[v] = o; return; }
    if (n < 3) return;
    const Fa = [0, 0, 0], R = [0, 0, 0];
    for (const fi of vFaces[v]) for (let c = 0; c < 3; c++) Fa[c] += fp[fi][c] / n;
    for (const e of vEdges[v]) for (let c = 0; c < 3; c++) R[c] += (P[e.a][c] + P[e.b][c]) / 2 / vEdges[v].length;
    out[v] = [0, 1, 2].map((c) => (Fa[c] + 2 * R[c] + (n - 3) * p[c]) / n);
  });
  const nf = [];
  Fs.forEach((f, fi) => f.forEach((v, i) => {
    const nx = f[(i + 1) % f.length], pv = f[(i - 1 + f.length) % f.length];
    nf.push([v, edgePt.get(ek(v, nx)), fpIdx[fi], edgePt.get(ek(pv, v))]);
  }));
  return [out, nf];
}
for (let it = 0; it < 2; it++) [pos, faces] = catmullClark(pos, faces);

// normalise: centre on the bounding box, scale so the front-to-back length is 2.7 scene units
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (const p of pos) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p[c]); hi[c] = Math.max(hi[c], p[c]); }
const s = 2.7 / (hi[2] - lo[2]);
const ctr = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
pos = pos.map((p) => [(p[0] - ctr[0]) * s, (p[1] - ctr[1]) * s, (p[2] - ctr[2]) * s]);

// the scan includes a long brainstem: shorten it so the brain reads as a brain, not a mushroom
pos = pos.map((p) => (p[1] < -0.62 ? [p[0], -0.62 + (p[1] + 0.62) * 0.4, p[2]] : p));

const tris = []; for (const f of faces) for (let i = 1; i < f.length - 1; i++) tris.push(f[0], f[i], f[i + 1]);
const n = pos.length;
// vertex normals + cavity (concave → dark fold value)
const N = pos.map(() => [0, 0, 0]);
for (let t = 0; t < tris.length; t += 3) {
  const a = pos[tris[t]], b = pos[tris[t + 1]], c = pos[tris[t + 2]];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  for (let k = 0; k < 3; k++) for (let c2 = 0; c2 < 3; c2++) N[tris[t + k]][c2] += nn[c2];
}
for (const v of N) { const l = Math.hypot(...v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; }
const nb = pos.map(() => new Set());
for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { nb[tris[t + k]].add(tris[t + (k + 1) % 3]); nb[tris[t + k]].add(tris[t + (k + 2) % 3]); }
const smoothOnce = (a) => a.map((_, i) => { let s2 = 0; for (const j of nb[i]) s2 += a[j]; return (a[i] + s2) / (1 + nb[i].size); });
let cav = pos.map((p, i) => { const m = [0, 0, 0]; for (const j of nb[i]) for (let c = 0; c < 3; c++) m[c] += pos[j][c] / nb[i].size; return ((m[0] - p[0]) * N[i][0] + (m[1] - p[1]) * N[i][1] + (m[2] - p[2]) * N[i][2]); });
// larger-scale cavity: how far the vertex lies inside the average of a wider neighbourhood
let wide = pos.map((p) => p[0]); // placeholder replaced below
{
  const sm = [0, 1, 2].map((c) => { let a = pos.map((p) => p[c]); for (let k = 0; k < 6; k++) a = smoothOnce(a); return a; });
  wide = pos.map((p, i) => (sm[0][i] - p[0]) * N[i][0] + (sm[1][i] - p[1]) * N[i][1] + (sm[2][i] - p[2]) * N[i][2]);
}
cav = smoothOnce(cav).map((c, i) => c * 0.4 + wide[i] * 1.0);
const sorted = [...cav].sort((a, b) => a - b), q = (f) => sorted[Math.floor(f * (sorted.length - 1))];
const lo2 = q(0.04), hi2 = q(0.96);
const fold = cav.map((c) => Math.min(1, Math.max(0, 1 - (c - lo2) / (hi2 - lo2))));   // concave (large c) → 0 (dark)

const idxCount = tris.length;
if (n > 65535) throw new Error(`too many vertices for u16 indices: ${n}`);
const pad = (4 - (n % 4)) % 4;
const buf = Buffer.alloc(8 + n * 12 + n + pad + idxCount * 2);
buf.writeUInt32LE(n, 0); buf.writeUInt32LE(idxCount, 4);
let o = 8; for (const p of pos) for (let c = 0; c < 3; c++) { buf.writeFloatLE(p[c], o); o += 4; }
for (const f of fold) buf[o++] = Math.round(f * 255); o += pad;
for (const t of tris) { buf.writeUInt16LE(t, o); o += 2; }
writeFileSync(new URL("../public/Assets/brain.bin", import.meta.url), buf);
console.log({ vertices: n, triangles: idxCount / 3, bytes: buf.length, size: pos.reduce((a, p) => [Math.max(a[0], Math.abs(p[0])), Math.max(a[1], Math.abs(p[1])), Math.max(a[2], Math.abs(p[2]))], [0, 0, 0]) });
