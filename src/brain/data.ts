/** Reads public/Assets/brain.bin (layout: see tools/build-brain-model.mjs). One fetch is shared by the opening animation and the 3D brain. */
export interface BrainData { pos: Float32Array; fold: Float32Array; idx: Uint16Array }

let cached: Promise<BrainData> | null = null;
export function fetchBrainData(url = "/Assets/brain.bin"): Promise<BrainData> {
  cached ??= fetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`brain model: HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const head = new Uint32Array(buf, 0, 2), n = head[0] as number, idxCount = head[1] as number;
    const foldOff = 8 + n * 12;
    const foldBytes = new Uint8Array(buf, foldOff, n);
    const fold = new Float32Array(n);
    for (let i = 0; i < n; i++) fold[i] = (foldBytes[i] as number) / 255;
    return { pos: new Float32Array(buf, 8, n * 3), fold, idx: new Uint16Array(buf, foldOff + n + ((4 - (n % 4)) % 4), idxCount) };
  });
  cached.catch(() => { cached = null; });
  return cached;
}

/**
 * Side-view point network of the real brain: one point per small cell of the lateral surface (creases preferred, so the
 * folds read), each joined to its nearest neighbours. Coordinates: x = front (left) to back, y = down; units of the model.
 */
export interface BrainCloud { x: Float32Array; y: Float32Array; edges: [number, number][]; key: Uint8Array }
export function brainCloud(d: BrainData, cell = 0.05): BrainCloud {
  const n = d.pos.length / 3;
  const best = new Map<string, number>();
  const cellOf = (i: number) => `${Math.round(-(d.pos[i * 3 + 2] as number) / cell)},${Math.round(-(d.pos[i * 3 + 1] as number) / cell)}`;
  for (let i = 0; i < n; i++) {
    if ((d.pos[i * 3] as number) < -0.04) continue;                        // the visible, lateral side and the top of the brain
    const k = cellOf(i), cur = best.get(k);
    if (cur === undefined || (d.fold[i] as number) < (d.fold[cur] as number)) best.set(k, i);   // prefer the deepest crease in the cell
  }
  const picked = [...best.values()];
  const x = new Float32Array(picked.length), y = new Float32Array(picked.length), key = new Uint8Array(picked.length);
  const grid = new Map<string, number[]>();
  picked.forEach((v, i) => {
    x[i] = -(d.pos[v * 3 + 2] as number); y[i] = -(d.pos[v * 3 + 1] as number);
    key[i] = (d.fold[v] as number) < 0.3 ? 1 : 0;
    const g = `${Math.floor((x[i] as number) / (cell * 2))},${Math.floor((y[i] as number) / (cell * 2))}`;
    (grid.get(g) ?? grid.set(g, []).get(g) as number[]).push(i);
  });
  const edges: [number, number][] = [], seen = new Set<number>();
  const reach = cell * 1.9;
  for (let i = 0; i < picked.length; i++) {
    const gx = Math.floor((x[i] as number) / (cell * 2)), gy = Math.floor((y[i] as number) / (cell * 2));
    const near: [number, number][] = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${gx + a},${gy + b}`) ?? []) {
      if (j <= i) continue;
      const dd = Math.hypot((x[i] as number) - (x[j] as number), (y[i] as number) - (y[j] as number));
      if (dd < reach) near.push([dd, j]);
    }
    near.sort((p, q) => p[0] - q[0]);
    for (const [, j] of near.slice(0, 3)) { const k = i * 100003 + j; if (!seen.has(k)) { seen.add(k); edges.push([i, j]); } }
  }
  return { x, y, edges, key };
}
