/** A tiny multilayer perceptron with real forward and backward passes (tanh hidden, sigmoid output, squared error). */
export interface Net { sizes: number[]; W: number[][][]; b: number[][] }
export interface Pass { a: number[][]; z: number[][] }
export interface Grads { dW: number[][][]; db: number[][]; delta: number[][] }

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNet(sizes: number[], seed = 7): Net {
  const r = rng(seed);
  const W: number[][][] = [];
  const b: number[][] = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const nIn = sizes[l] as number;
    const nOut = sizes[l + 1] as number;
    const scale = Math.sqrt(2 / (nIn + nOut)) * 1.8;
    W.push(Array.from({ length: nOut }, () => Array.from({ length: nIn }, () => (r() * 2 - 1) * scale)));
    b.push(Array.from({ length: nOut }, () => 0));
  }
  return { sizes, W, b };
}

export const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

export function forward(net: Net, x: number[]): Pass {
  const a: number[][] = [x];
  const z: number[][] = [x];
  const last = net.W.length - 1;
  net.W.forEach((Wl, l) => {
    const prev = a[l] as number[];
    const zl = Wl.map((row, j) => row.reduce((s, w, i) => s + w * (prev[i] as number), net.b[l]![j] as number));
    z.push(zl);
    a.push(zl.map((v) => (l === last ? sigmoid(v) : Math.tanh(v))));
  });
  return { a, z };
}

export const loss = (y: number[], t: number[]): number => y.reduce((s, v, i) => s + 0.5 * (v - (t[i] as number)) ** 2, 0);

export function backward(net: Net, pass: Pass, target: number[]): Grads {
  const L = net.W.length;
  const delta: number[][] = Array.from({ length: L + 1 }, () => []);
  const out = pass.a[L] as number[];
  delta[L] = out.map((y, j) => (y - (target[j] as number)) * y * (1 - y));
  for (let l = L - 1; l >= 1; l--) {
    const Wn = net.W[l] as number[][];
    const dn = delta[l + 1] as number[];
    const al = pass.a[l] as number[];
    delta[l] = al.map((act, i) => Wn.reduce((s, row, j) => s + (row[i] as number) * (dn[j] as number), 0) * (1 - act * act));
  }
  const dW = net.W.map((Wl, l) => Wl.map((row, j) => row.map((_, i) => (delta[l + 1]![j] as number) * (pass.a[l]![i] as number))));
  const db = net.b.map((_, l) => [...(delta[l + 1] as number[])]);
  return { dW, db, delta };
}

export function step(net: Net, g: Grads, lr: number): void {
  net.W.forEach((Wl, l) => Wl.forEach((row, j) => row.forEach((_, i) => { row[i] = (row[i] as number) - lr * (g.dW[l]![j]![i] as number); })));
  net.b.forEach((bl, l) => bl.forEach((_, j) => { bl[j] = (bl[j] as number) - lr * (g.db[l]![j] as number); }));
}
