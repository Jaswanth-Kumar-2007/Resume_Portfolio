import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Line, LineBasicMaterial, LineSegments, PerspectiveCamera, Points,
  PointsMaterial, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from "three";
import { Disposer } from "../lib/dom";

export interface HotspotDef { id: string; label: string; href: string; target: [number, number, number] }
export interface BrainOptions { reducedMotion: boolean; lite: boolean; hotspots: HotspotDef[]; overlay: HTMLElement }
export interface BrainHandle { destroy(): void }

/* ---------- deterministic helpers ---------- */
function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth folding noise: its crests become gyri, its troughs sulci. */
const fold = (x: number, y: number, z: number): number =>
  0.65 * Math.sin(x * 5.3 + Math.sin(y * 3.9)) * Math.sin(y * 4.7 + Math.sin(z * 3.3)) * Math.sin(z * 5.1 + Math.sin(x * 3.1)) +
  0.35 * Math.sin(x * 11 + y * 7 + Math.sin(z * 6)) * Math.sin(z * 9 - y * 5);

/* ---------- brain model ----------
 * Coordinates: x = left/right, y = up, z = front (+) to back (−). Two cerebral hemispheres with a
 * longitudinal fissure, a temporal bulge, a lateral (Sylvian) groove, folded cortex, a cerebellum
 * with horizontal folia and a brainstem. White-matter arcs run beneath the surface. */
export interface BrainData {
  positions: Float32Array; count: number; total: number; edges: Uint32Array; arcStart: number; cortex: number;
}

function cortexPoint(rnd: () => number, side: 1 | -1): Vector3 | null {
  const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
  const dx = r * Math.cos(th), dy = u, dz = r * Math.sin(th);
  const ridge = fold(dx * 1.3, dy * 1.3, dz * 1.1);
  const onSurface = rnd() < 0.93;
  if (onSurface && rnd() > 0.3 + 0.7 * (0.5 + 0.5 * ridge)) return null;      // dwell on gyral crests

  let y = dy * 0.8, z = dz * 1.3;
  if (y < 0) y *= 0.62;                                                       // flatter underside
  const zf = z / 1.3;
  const taper = zf < -0.4 ? 1 - 0.2 * ((-zf - 0.4) / 0.6) : 1;                // occipital taper
  const tb = Math.exp(-(((y + 0.36) / 0.26) ** 2 + ((z - 0.1) / 0.55) ** 2)); // temporal lobe bulge
  const sylv = Math.exp(-(((y - (-0.1 - z * 0.16)) / 0.075) ** 2)) * smooth(-0.7, -0.2, z) * smooth(1.0, 0.6, z); // lateral groove
  const lateral = dx * side;
  const k = (1 + 0.075 * ridge) * (1 - 0.11 * sylv * Math.max(0, lateral)) * (onSurface ? 1 : 0.5 + rnd() * 0.4);
  y = (y - 0.14 * tb * (dy < 0 ? 1 : 0.3)) * k * taper;
  z = z * k;
  const xl = lateral > 0 ? lateral * 0.74 * (1 + 0.1 * tb) * k * taper : lateral * 0.74 * 0.28 * k;  // flat medial wall
  const x = side * (0.31 + xl);
  if (Math.abs(x) < 0.06) return null;
  return new Vector3(x, y + 0.06, z);
}

export function buildBrain(count: number, seed = 11): BrainData {
  const rnd = mulberry(seed);
  const pts: Vector3[] = [];
  const sideOf: number[] = [];
  const nCortex = Math.floor(count * 0.82), nCereb = Math.floor(count * 0.11);

  while (pts.length < nCortex) {
    const side: 1 | -1 = pts.length % 2 === 0 ? 1 : -1;
    const p = cortexPoint(rnd, side);
    if (p) { pts.push(p); sideOf.push(side); }
  }
  for (let n = 0; n < nCereb; n++) {                                          // cerebellum with folia
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const folia = 1 + 0.07 * Math.sin(u * 26);
    const surf = rnd() < 0.9 ? 1 : 0.6 + rnd() * 0.3;
    pts.push(new Vector3(r * Math.cos(th) * 0.58 * folia * surf, u * 0.27 * folia * surf - 0.62, r * Math.sin(th) * 0.42 * folia * surf - 0.98));
    sideOf.push(0);
  }
  while (pts.length < count) {                                                // brainstem
    const t = rnd(), a = rnd() * Math.PI * 2, rad = 0.095 - 0.025 * t;
    pts.push(new Vector3(Math.cos(a) * rad, -0.42 - t * 0.85, -0.2 - t * 0.38 + Math.sin(a) * rad));
    sideOf.push(0);
  }

  // surface neighbours through a spatial hash
  const cell = 0.17, grid = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  pts.forEach((v, i) => { const k = key(v.x, v.y, v.z); const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); });
  const seen = new Set<number>();
  const edges: number[] = [];
  const maxLen2 = cell * cell;
  pts.forEach((v, i) => {
    const cx = Math.floor(v.x / cell), cy = Math.floor(v.y / cell), cz = Math.floor(v.z / cell);
    const near: [number, number][] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
      for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) if (j !== i) near.push([v.distanceToSquared(pts[j] as Vector3), j]);
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near.slice(0, 3)) {
      if (d > maxLen2) break;
      const a = Math.min(i, j), b = Math.max(i, j), id = a * count + b;
      if (!seen.has(id)) { seen.add(id); edges.push(a, b); }
    }
  });

  // white-matter arcs beneath the surface (extra vertices, not rendered as nodes)
  const extra: Vector3[] = [];
  const arcStart = edges.length / 2;
  const SEG = 16;
  const addArc = (a: Vector3, b: Vector3, pull: number) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const ctrl = mid.clone().multiply(new Vector3(0.35, pull, 0.55));
    let prev = -1;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const q = a.clone().multiplyScalar((1 - t) ** 2).add(ctrl.clone().multiplyScalar(2 * (1 - t) * t)).add(b.clone().multiplyScalar(t * t));
      extra.push(q);
      const idx = count + extra.length - 1;
      if (prev >= 0) edges.push(prev, idx);
      prev = idx;
    }
  };
  const nArcs = Math.floor(count * 0.03);
  for (let n = 0; n < nArcs; n++) {
    const i = Math.floor(rnd() * nCortex), a = pts[i] as Vector3;
    let best = -1, bd = 0;
    for (let t = 0; t < 30; t++) {
      const j = Math.floor(rnd() * nCortex), dd = a.distanceToSquared(pts[j] as Vector3);
      if (dd > bd && dd < 3.2 && (sideOf[j] === sideOf[i] || rnd() < 0.15)) { bd = dd; best = j; }
    }
    if (best >= 0 && bd > 0.5) addArc(a, pts[best] as Vector3, 0.6);
  }
  for (let n = 0; n < 8; n++) {                                               // stem-to-cortex tracts
    const j = Math.floor(rnd() * nCortex);
    if ((pts[j] as Vector3).y > 0.3) addArc(new Vector3(0, -0.5, -0.25), pts[j] as Vector3, 0.5);
  }

  const total = count + extra.length;
  const positions = new Float32Array(total * 3);
  pts.forEach((v, i) => v.toArray(positions, i * 3));
  extra.forEach((v, i) => v.toArray(positions, (count + i) * 3));
  return { positions, count, total, edges: Uint32Array.from(edges), arcStart, cortex: nCortex };
}

/* ---------- shaders ----------
 * Every layer shares one displacement field. `uIntro` (1 → 0) assembles the brain from scattered particles when the
 * page opens. `uHover` (0 → 1) scatters the particles near the cursor and they merge back when it leaves. Hotspot
 * nodes are pinned so their links stay reachable while the rest of the cortex disperses. */
const SCATTER = /* glsl */ `
  attribute vec3 aDir;
  uniform float uIntro, uHover, uAspect, uRadius; uniform vec2 uMouse;
  vec3 scatter(vec3 p, float pin) {
    vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    vec2 ndc = c.xy / c.w; ndc.x *= uAspect;
    float near = smoothstep(uRadius, 0.0, distance(ndc, uMouse));
    float amt = (near * 1.5 + 0.05) * uHover * (1.0 - pin) + uIntro * 2.4;
    return p + aDir * amt;
  }`;
const NODE_VERT = /* glsl */ `
  attribute float aSeed; attribute float aAccent; attribute float aScale;
  uniform float uTime, uReveal, uPx, uNear, uRange;
  varying float vAlpha; varying float vAccent;
  ${SCATTER}
  void main() {
    float pin = step(1.5, aScale);
    vec3 p = scatter(position, pin);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    float rim = pow(1.0 - abs(n.z), 1.4);
    float depth = clamp(1.0 - (-mv.z - uNear) / uRange, 0.12, 1.0);
    float tw = 0.65 + 0.35 * sin(uTime * 1.4 + aSeed * 40.0);
    gl_PointSize = (0.8 + aAccent * 0.9 + 0.45 * tw + rim * 0.55) * aScale * 0.0098 * uPx / -mv.z;
    vAlpha = uReveal * depth * (0.62 + 0.6 * tw + 1.1 * rim) * step(0.01, aScale);
    vAccent = aAccent;
    gl_Position = projectionMatrix * mv;
  }`;
const NODE_FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uSilver, uBlue; varying float vAlpha; varying float vAccent;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(mix(uSilver, uBlue, vAccent), (core * core * 0.7 + core * 0.3) * vAlpha);
  }`;
const LINE_VERT = /* glsl */ `
  uniform float uReveal, uNear, uRange, uOpacity; varying float vA;
  ${SCATTER}
  void main() {
    vec3 p = scatter(position, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    float rim = pow(1.0 - abs(n.z), 1.3);
    float depth = clamp(1.0 - (-mv.z - uNear) / uRange, 0.06, 1.0);
    vA = uOpacity * uReveal * depth * (0.35 + 1.0 * rim) * (1.0 - 0.6 * uHover);
    gl_Position = projectionMatrix * mv;
  }`;
const LINE_FRAG = /* glsl */ `
  precision mediump float; uniform vec3 uColor; varying float vA;
  void main() { gl_FragColor = vec4(uColor, vA); }`;
const PULSE_VERT = /* glsl */ `
  attribute float aSize; uniform float uPx, uReveal, uNear, uRange; varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float depth = clamp(1.0 - (-mv.z - uNear) / uRange, 0.15, 1.0);
    gl_PointSize = aSize * 0.0024 * uPx / -mv.z;
    vA = uReveal * depth;
    gl_Position = projectionMatrix * mv;
  }`;
const PULSE_FRAG = /* glsl */ `
  precision mediump float; uniform vec3 uColor; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * vA);
  }`;

const GLOW = new Color("#E4F0FF");        // blue-tinted white, like the reference
const BLUE = new Color("#4F8DFF");
const LINEC = new Color("#8DBBFF");
const BASE_YAW = -Math.PI / 2 + 0.28;     // lateral view: the front of the brain points toward the text
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** Floating plexus (dots, thin lines, a few triangles) behind the brain, like the reference image. */
function buildPlexus(lite: boolean): { group: Group; dispose: () => void } {
  const rnd = mulberry(77);
  const group = new Group();
  const N = lite ? 26 : 48;
  const pts: Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    pts.push(new Vector3(side * (1.9 + rnd() * 3.4), (rnd() - 0.5) * 4.2, -1.6 + rnd() * 3.2));
    if (rnd() < 0.3) pts[pts.length - 1]!.x *= 0.5;
  }
  const dotGeo = new BufferGeometry().setFromPoints(pts);
  const dots = new Points(dotGeo, new PointsMaterial({ color: GLOW, size: 0.045, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending }));
  const seg: Vector3[] = [];
  for (let i = 0; i < N; i++) {
    let best = -1, bd = 1e9;
    for (let j = 0; j < N; j++) if (j !== i) { const dd = (pts[i] as Vector3).distanceToSquared(pts[j] as Vector3); if (dd < bd) { bd = dd; best = j; } }
    if (best >= 0 && bd < 4.5 && rnd() < 0.55) seg.push(pts[i] as Vector3, pts[best] as Vector3);
  }
  const lineGeo = new BufferGeometry().setFromPoints(seg);
  const lines = new LineSegments(lineGeo, new LineBasicMaterial({ color: LINEC, transparent: true, opacity: 0.22, depthWrite: false, blending: AdditiveBlending }));
  group.add(dots, lines);
  const tris: Line[] = [];
  const triMat = new LineBasicMaterial({ color: GLOW, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending });
  const triGeo = new BufferGeometry().setFromPoints([new Vector3(0, 0.18, 0), new Vector3(-0.16, -0.12, 0), new Vector3(0.16, -0.12, 0), new Vector3(0, 0.18, 0)]);
  for (let i = 0; i < (lite ? 2 : 4); i++) {
    const t = new Line(triGeo, triMat);
    t.position.set((i % 2 ? 1 : -1) * (2.4 + rnd() * 2), (rnd() - 0.5) * 3, -0.5 + rnd());
    t.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    t.userData.spin = (rnd() - 0.5) * 0.8;
    tris.push(t); group.add(t);
  }
  group.userData.tris = tris;
  return { group, dispose: () => { dotGeo.dispose(); lineGeo.dispose(); triGeo.dispose(); (dots.material as PointsMaterial).dispose(); (lines.material as LineBasicMaterial).dispose(); triMat.dispose(); } };
}

export function mountBrain(canvas: HTMLCanvasElement, host: HTMLElement, opts: BrainOptions): BrainHandle {
  const d = new Disposer();
  const renderer = new WebGLRenderer({ canvas, antialias: !opts.lite, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.lite ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 50);
  const camHome = new Vector3(0, 0.1, 6.2);
  camera.position.copy(camHome).multiplyScalar(1.5);

  const data = buildBrain(opts.lite ? 2400 : 6500);
  const group = new Group();
  scene.add(group);
  const plexus = buildPlexus(opts.lite);
  scene.add(plexus.group);

  /* per-vertex scatter direction: random, biased outward */
  const rnd = mulberry(5);
  const dirs = new Float32Array(data.total * 3);
  for (let i = 0; i < data.total; i++) {
    const x = data.positions[i * 3] as number, y = data.positions[i * 3 + 1] as number, z = data.positions[i * 3 + 2] as number;
    const l = Math.hypot(x, y, z) || 1;
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u), m = 0.55 + rnd() * 0.9;
    dirs[i * 3] = (r * Math.cos(th) + (x / l) * 0.7) * m; dirs[i * 3 + 1] = (u + (y / l) * 0.7) * m; dirs[i * 3 + 2] = (r * Math.sin(th) + (z / l) * 0.7) * m;
  }

  /* hotspots: pick the real cortex node closest to each target and light it up */
  const seeds = new Float32Array(data.total), accent = new Float32Array(data.total), scale = new Float32Array(data.total);
  for (let i = 0; i < data.total; i++) {
    const isNode = i < data.count;
    seeds[i] = rnd(); scale[i] = isNode ? 1 : 0; accent[i] = isNode && rnd() < 0.025 ? 1 : 0;
  }
  const anchors = opts.hotspots.map((h) => {
    let best = 0, bd = Infinity;
    const [tx, ty, tz] = h.target;
    for (let i = 0; i < data.count; i++) {
      const x = data.positions[i * 3] as number, y = data.positions[i * 3 + 1] as number, z = data.positions[i * 3 + 2] as number;
      if (tx > 0.2 && x < 0.2) continue;
      const dd = (x - tx) ** 2 + (y - ty) ** 2 + (z - tz) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
    accent[best] = 1; scale[best] = 3.4;
    return best;
  });

  const shared = {
    uIntro: { value: 1 }, uHover: { value: 0 }, uAspect: { value: 1 }, uRadius: { value: 0.62 }, uMouse: { value: new Vector2(9, 9) },
  };
  const nodeGeo = new BufferGeometry();
  nodeGeo.setAttribute("position", new BufferAttribute(data.positions, 3));
  nodeGeo.setAttribute("aDir", new BufferAttribute(dirs, 3));
  nodeGeo.setAttribute("aSeed", new BufferAttribute(seeds, 1));
  nodeGeo.setAttribute("aAccent", new BufferAttribute(accent, 1));
  const scaleAttr = new BufferAttribute(scale, 1);
  nodeGeo.setAttribute("aScale", scaleAttr);
  const px = { value: 100 }, near = { value: 4.6 }, range = { value: 3.2 };
  const nodeMat = new ShaderMaterial({
    vertexShader: NODE_VERT, fragmentShader: NODE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { ...shared, uTime: { value: 0 }, uReveal: { value: 0 }, uPx: px, uNear: near, uRange: range, uSilver: { value: GLOW }, uBlue: { value: BLUE } },
  });
  group.add(new Points(nodeGeo, nodeMat));

  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute("position", new BufferAttribute(data.positions, 3));
  lineGeo.setAttribute("aDir", new BufferAttribute(dirs, 3));
  lineGeo.setIndex(new BufferAttribute(data.edges, 1));
  const lineMat = new ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { ...shared, uReveal: { value: 0 }, uNear: near, uRange: range, uOpacity: { value: 0.085 }, uColor: { value: LINEC } },
  });
  group.add(new LineSegments(lineGeo, lineMat));

  /* pulses travel along real connections, favouring the white-matter arcs */
  const edgeCount = data.edges.length / 2;
  const PULSES = opts.lite ? 40 : 120;
  const pulseEdge = new Uint32Array(PULSES), pulseT = new Float32Array(PULSES), pulseV = new Float32Array(PULSES);
  const pulsePos = new Float32Array(PULSES * 3), pulseSize = new Float32Array(PULSES);
  const prnd = mulberry(23);
  const respawn = (k: number) => {
    pulseEdge[k] = prnd() < 0.5 && edgeCount > data.arcStart ? data.arcStart + Math.floor(prnd() * (edgeCount - data.arcStart)) : Math.floor(prnd() * edgeCount);
    pulseT[k] = 0; pulseV[k] = 0.4 + prnd() * 0.8; pulseSize[k] = 5 + prnd() * 4;
  };
  for (let k = 0; k < PULSES; k++) { respawn(k); pulseT[k] = prnd(); }
  const pulseGeo = new BufferGeometry();
  pulseGeo.setAttribute("position", new BufferAttribute(pulsePos, 3));
  pulseGeo.setAttribute("aSize", new BufferAttribute(pulseSize, 1));
  const pulseMat = new ShaderMaterial({
    vertexShader: PULSE_VERT, fragmentShader: PULSE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uPx: px, uReveal: { value: 0 }, uNear: near, uRange: range, uColor: { value: BLUE } },
  });
  group.add(new Points(pulseGeo, pulseMat));
  const updatePulses = (dt: number) => {
    for (let k = 0; k < PULSES; k++) {
      pulseT[k] = (pulseT[k] as number) + dt * (pulseV[k] as number);
      if ((pulseT[k] as number) >= 1) respawn(k);
      const e = pulseEdge[k] as number, a = (data.edges[e * 2] as number) * 3, b = (data.edges[e * 2 + 1] as number) * 3, t = pulseT[k] as number;
      for (let c = 0; c < 3; c++) pulsePos[k * 3 + c] = (data.positions[a + c] as number) * (1 - t) + (data.positions[b + c] as number) * t;
    }
    (pulseGeo.getAttribute("position") as BufferAttribute).needsUpdate = true;
    (pulseGeo.getAttribute("aSize") as BufferAttribute).needsUpdate = true;
  };
  updatePulses(0);

  /* ---------- hotspot DOM: real links positioned over their anchor nodes ---------- */
  const spots = opts.hotspots.map((h) => {
    const a = document.createElement("a");
    a.className = "hs"; a.href = h.href; a.dataset.id = h.id; a.setAttribute("aria-label", `${h.label} — go to section`);
    const dot = document.createElement("span"); dot.className = "hs-dot"; dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span"); label.className = "hs-label"; label.textContent = h.label;
    a.append(dot, label);
    opts.overlay.append(a);
    return { def: h, el: a, x: 0, y: 0, facing: false };
  });
  d.add(() => spots.forEach((s) => s.el.remove()));
  const world = new Vector3();
  let W = 1, H = 1, hover = -1;
  let raf = 0, running = false, visible = true, tabVisible = !document.hidden;
  const t0 = performance.now();
  let last = t0;
  const pointer = { inside: false, x: 9, y: 9 };    // pointer in aspect-corrected NDC

  const placeSpots = (reveal: number) => {
    group.updateMatrixWorld();
    spots.forEach((s, i) => {
      const k = (anchors[i] as number) * 3;
      world.set(data.positions[k] as number, data.positions[k + 1] as number, data.positions[k + 2] as number);
      world.applyMatrix4(group.matrixWorld);
      s.facing = world.z > -0.5;                       // camera looks down −z: the near side of the brain has larger z
      world.project(camera);
      s.x = (world.x * 0.5 + 0.5) * W; s.y = (-world.y * 0.5 + 0.5) * H;
      s.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      s.el.dataset.side = s.x > W * 0.52 ? "right" : "left";
      s.el.classList.toggle("on", reveal > 0.92 && shared.uIntro.value < 0.02);
      s.el.classList.toggle("back", !s.facing);
      s.el.tabIndex = s.facing ? 0 : -1;
    });
  };

  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  let hoverTarget = 0;
  function draw(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const el = (now - t0) / 1000;
    const reveal = opts.reducedMotion ? 1 : easeOut(el / 2.2);
    const intro = opts.reducedMotion ? 0 : 1 - easeOut(el / 3.4);
    shared.uIntro.value = intro;
    nodeMat.uniforms.uReveal!.value = reveal; lineMat.uniforms.uReveal!.value = reveal;
    // scatter eases in quickly and merges back more slowly
    const k = 1 - Math.exp(-dt * (hoverTarget > shared.uHover.value ? 7 : 3.2));
    shared.uHover.value += (hoverTarget - shared.uHover.value) * k;
    const mk = 1 - Math.exp(-dt * 16);
    shared.uMouse.value.x += (pointer.x - shared.uMouse.value.x) * (shared.uMouse.value.x > 5 ? 1 : mk);
    shared.uMouse.value.y += (pointer.y - shared.uMouse.value.y) * (shared.uMouse.value.y > 5 ? 1 : mk);
    pulseMat.uniforms.uReveal!.value = reveal * Math.max(0, 1 - shared.uHover.value * 1.6) * (1 - intro);
    nodeMat.uniforms.uTime!.value = el;
    cur.x += (target.x - cur.x) * 0.045; cur.y += (target.y - cur.y) * 0.045;
    const sway = opts.reducedMotion ? 0 : Math.sin(el * 0.22) * 0.1;
    group.rotation.y = BASE_YAW + sway + cur.x * 0.2;
    group.rotation.x = 0.04 + cur.y * 0.08;
    camera.position.lerpVectors(camHome.clone().multiplyScalar(1.5), camHome, reveal);
    camera.lookAt(0, -0.05, 0);
    if (!opts.reducedMotion) {
      updatePulses(dt);
      plexus.group.rotation.y = Math.sin(el * 0.05) * 0.12 + cur.x * 0.05;
      plexus.group.position.y = Math.sin(el * 0.3) * 0.06;
      for (const t of plexus.group.userData.tris as Line[]) { t.rotation.y += dt * (t.userData.spin as number); t.rotation.x += dt * 0.15; }
    }
    renderer.render(scene, camera);
    placeSpots(reveal);
  }

  const syncHover = () => { hoverTarget = pointer.inside ? (hover >= 0 ? 0.22 : 1) : 0; if (opts.reducedMotion) hoverTarget = 0; };
  const setHover = (i: number) => {
    if (i === hover) return;
    if (hover >= 0) { scale[anchors[hover] as number] = 3.4; spots[hover]?.el.classList.remove("hover"); }
    hover = i;
    if (i >= 0) { scale[anchors[i] as number] = 6.5; spots[i]?.el.classList.add("hover"); }
    scaleAttr.needsUpdate = true;
    host.style.cursor = i >= 0 ? "pointer" : "";
    syncHover();
    if (!running) draw(performance.now() + 5000);
  };
  const nearest = (clientX: number, clientY: number, radius: number): number => {
    const r = host.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    let best = -1, bd = radius * radius;
    spots.forEach((s, i) => { if (!s.facing) return; const dd = (s.x - x) ** 2 + (s.y - y) ** 2; if (dd < bd) { bd = dd; best = i; } });
    return best;
  };
  const track = (clientX: number, clientY: number) => {
    const r = host.getBoundingClientRect();
    const inside = clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    pointer.inside = inside;
    pointer.x = ((clientX - r.left) / r.width * 2 - 1) * (r.width / r.height);
    pointer.y = -((clientY - r.top) / r.height * 2 - 1);
    syncHover();
  };

  /* ---------- sizing ---------- */
  const resize = () => {
    W = Math.max(1, host.clientWidth); H = Math.max(1, host.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    shared.uAspect.value = W / H;
    camHome.z = W / H < 1 ? 6.3 / Math.min(1, (W / H) * 1.12) : 6.2;
    camera.updateProjectionMatrix();
    px.value = (dpr * H) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    near.value = camHome.z - 1.5; range.value = 3.3;
    if (!running) draw(performance.now() + 5000);
  };

  /* ---------- interaction ---------- */
  d.on(window, "pointermove", (e) => {
    if (!opts.reducedMotion) { target.x = (e.clientX / window.innerWidth - 0.5) * 2; target.y = (e.clientY / window.innerHeight - 0.5) * 2; }
    if (e.pointerType === "mouse") { track(e.clientX, e.clientY); setHover(pointer.inside ? nearest(e.clientX, e.clientY, 46) : -1); }
  }, { passive: true });
  d.on(host, "pointerdown", (e: Event) => {                              // touch: scatter while the finger is down
    const m = e as PointerEvent;
    if (m.pointerType !== "mouse") track(m.clientX, m.clientY);
  });
  const release = () => { pointer.inside = false; syncHover(); };
  d.on(window, "pointerup", (e: Event) => { if ((e as PointerEvent).pointerType !== "mouse") window.setTimeout(release, 350); });
  d.on(window, "pointercancel", release);
  d.on(host, "click", (e: Event) => {
    const m = e as MouseEvent;
    if ((m.target as HTMLElement).closest("a.hs")) return;                 // the real link handles itself
    const i = nearest(m.clientX, m.clientY, opts.lite ? 64 : 52);
    if (i >= 0) (spots[i] as { el: HTMLAnchorElement }).el.click();
  });
  d.on(host, "pointerleave", () => { pointer.inside = false; setHover(-1); syncHover(); });
  spots.forEach((s, i) => {
    s.el.addEventListener("pointerenter", () => setHover(i));
    s.el.addEventListener("focus", () => setHover(i));
    s.el.addEventListener("blur", () => setHover(-1));
  });

  /* ---------- loop ---------- */
  const frame = (now: number) => { raf = requestAnimationFrame(frame); draw(now); };
  const sync = () => {
    const should = visible && tabVisible && !opts.reducedMotion;
    if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!should && running) { running = false; cancelAnimationFrame(raf); }
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  d.add(() => ro.disconnect());
  const io = new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; sync(); }, { threshold: 0.01 });
  io.observe(host);
  d.add(() => io.disconnect());
  d.on(document, "visibilitychange", () => { tabVisible = !document.hidden; sync(); });
  resize();
  if (opts.reducedMotion) draw(performance.now() + 5000); else sync();
  d.on(canvas, "webglcontextlost", (e: Event) => { e.preventDefault(); running = false; cancelAnimationFrame(raf); });

  return {
    destroy() {
      running = false; cancelAnimationFrame(raf); d.dispose();
      nodeGeo.dispose(); lineGeo.dispose(); pulseGeo.dispose(); nodeMat.dispose(); lineMat.dispose(); pulseMat.dispose(); plexus.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
