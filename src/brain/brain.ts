import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from "three";
import { Disposer } from "../lib/dom";

export interface BrainOptions { reducedMotion: boolean; lite: boolean }
export interface BrainHandle { destroy(): void }

/* ---------- procedural brain geometry (deterministic) ---------- */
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

/** Cheap smooth noise used to fold the cortex into gyri. */
const fold = (x: number, y: number, z: number): number =>
  Math.sin(x * 5.1 + Math.sin(y * 3.7)) * Math.sin(y * 4.3 + Math.sin(z * 3.1)) * Math.sin(z * 4.9 + Math.sin(x * 2.9));

export interface BrainData { positions: Float32Array; edges: Uint32Array; count: number }

export function buildBrain(count: number, seed = 11): BrainData {
  const rnd = mulberry(seed);
  const pts: Vector3[] = [];
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rnd(); return (s - 2) / 0.58; };
  const cortex = Math.floor(count * 0.86);

  while (pts.length < cortex) {
    const side = rnd() < 0.5 ? -1 : 1;
    // random direction on a sphere, mapped to a cerebral hemisphere ellipsoid
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    let x = r * Math.cos(th), y = u, z = r * Math.sin(th);
    const surface = rnd() < 0.9 ? 1 : 0.55 + rnd() * 0.4;           // mostly cortex, some depth
    const bump = 1 + 0.085 * fold(x, y, z);
    const k = surface * bump;
    x = x * 0.78 * k + side * 0.5; y = y * 0.82 * k + 0.05; z = z * 1.28 * k;
    if (Math.abs(x) < 0.07) continue;                                // longitudinal fissure
    y -= Math.max(0, -z - 0.3) * 0.12;                                // slight occipital droop
    pts.push(new Vector3(x, y, z));
  }
  // cerebellum
  while (pts.length < cortex + Math.floor(count * 0.1)) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const ridge = 1 + 0.06 * Math.sin(u * 22);
    pts.push(new Vector3(r * Math.cos(th) * 0.62 * ridge, u * 0.28 * ridge - 0.7, r * Math.sin(th) * 0.46 * ridge - 0.95));
  }
  // brainstem
  while (pts.length < count) {
    const t = rnd();
    pts.push(new Vector3(gauss() * 0.05, -0.55 - t * 0.7, -0.15 - t * 0.35 + gauss() * 0.04));
  }

  // k-nearest-neighbour edges via a spatial hash
  const cell = 0.2, grid = new Map<string, number[]>();
  const key = (v: Vector3) => `${Math.floor(v.x / cell)},${Math.floor(v.y / cell)},${Math.floor(v.z / cell)}`;
  pts.forEach((v, i) => { const k = key(v); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); });
  const edgeSet = new Set<number>();
  const edges: number[] = [];
  const maxLen2 = 0.19 * 0.19;
  pts.forEach((v, i) => {
    const cx = Math.floor(v.x / cell), cy = Math.floor(v.y / cell), cz = Math.floor(v.z / cell);
    const near: [number, number][] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
      for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) if (j !== i) near.push([v.distanceToSquared(pts[j] as Vector3), j]);
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near.slice(0, 3)) {
      if (d > maxLen2) break;
      const a = Math.min(i, j), b = Math.max(i, j), id = a * count + b;
      if (!edgeSet.has(id)) { edgeSet.add(id); edges.push(a, b); }
    }
  });
  // a few long-range "callosal" links between hemispheres
  for (let n = 0; n < Math.floor(count * 0.03); n++) {
    const i = Math.floor(rnd() * cortex), v = pts[i] as Vector3;
    let best = -1, bd = 9;
    for (let t = 0; t < 40; t++) { const j = Math.floor(rnd() * cortex), w = pts[j] as Vector3; if (Math.sign(w.x) === Math.sign(v.x)) continue; const d = v.distanceToSquared(w); if (d < bd) { bd = d; best = j; } }
    if (best >= 0 && bd < 0.5) edges.push(Math.min(i, best), Math.max(i, best));
  }

  const positions = new Float32Array(count * 3);
  pts.forEach((v, i) => v.toArray(positions, i * 3));
  return { positions, edges: Uint32Array.from(edges), count };
}

/* ---------- shaders ---------- */
const NODE_VERT = /* glsl */ `
  attribute float aSeed; attribute float aAccent;
  uniform float uTime, uReveal, uPx;
  varying float vAlpha; varying float vAccent;
  void main() {
    vec3 p = position * mix(0.55, 1.0, uReveal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float tw = 0.65 + 0.35 * sin(uTime * 1.3 + aSeed * 40.0);
    gl_PointSize = (1.0 + aAccent * 1.1 + 0.6 * tw) * 0.011 * uPx / -mv.z;
    vAlpha = uReveal * (0.45 + 0.55 * tw);
    vAccent = aAccent;
    gl_Position = projectionMatrix * mv;
  }`;
const NODE_FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uSilver, uBlue; varying float vAlpha; varying float vAccent;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.05, d) * vAlpha;
    gl_FragColor = vec4(mix(uSilver, uBlue, vAccent), a);
  }`;
const PULSE_VERT = /* glsl */ `
  attribute float aSize; uniform float uPx, uReveal; varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position * mix(0.55, 1.0, uReveal), 1.0);
    gl_PointSize = aSize * 0.0026 * uPx / -mv.z;
    vA = uReveal;
    gl_Position = projectionMatrix * mv;
  }`;
const PULSE_FRAG = /* glsl */ `
  precision mediump float; uniform vec3 uColor; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * vA);
  }`;

const SILVER = new Color("#A1A1AA");
const OFFWHITE = new Color("#F4F4F2");
const BLUE = new Color("#3B82F6");

export function mountBrain(canvas: HTMLCanvasElement, host: HTMLElement, opts: BrainOptions): BrainHandle {
  const d = new Disposer();
  const renderer = new WebGLRenderer({ canvas, antialias: !opts.lite, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.lite ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 50);
  const camHome = new Vector3(0.0, 0.18, 6.1);
  camera.position.copy(camHome).multiplyScalar(1.5);

  const data = buildBrain(opts.lite ? 900 : 2200);
  const group = new Group();
  scene.add(group);

  // nodes
  const seeds = new Float32Array(data.count), accent = new Float32Array(data.count);
  const rnd = mulberry(5);
  for (let i = 0; i < data.count; i++) { seeds[i] = rnd(); accent[i] = rnd() < 0.06 ? 1 : 0; }
  const nodeGeo = new BufferGeometry();
  nodeGeo.setAttribute("position", new BufferAttribute(data.positions, 3));
  nodeGeo.setAttribute("aSeed", new BufferAttribute(seeds, 1));
  nodeGeo.setAttribute("aAccent", new BufferAttribute(accent, 1));
  const px = { value: 100 };
  const nodeMat = new ShaderMaterial({
    vertexShader: NODE_VERT, fragmentShader: NODE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uPx: px, uSilver: { value: OFFWHITE }, uBlue: { value: BLUE } },
  });
  group.add(new Points(nodeGeo, nodeMat));

  // connections
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute("position", new BufferAttribute(data.positions, 3));
  lineGeo.setIndex(new BufferAttribute(data.edges, 1));
  const lineMat = new LineBasicMaterial({ color: SILVER, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
  const lines = new LineSegments(lineGeo, lineMat);
  group.add(lines);

  // pulses travelling along connections
  const edgeCount = data.edges.length / 2;
  const PULSES = opts.lite ? 40 : 110;
  const pulseEdge = new Uint32Array(PULSES), pulseT = new Float32Array(PULSES), pulseV = new Float32Array(PULSES);
  const pulsePos = new Float32Array(PULSES * 3), pulseSize = new Float32Array(PULSES);
  const prnd = mulberry(23);
  const respawn = (k: number) => { pulseEdge[k] = Math.floor(prnd() * edgeCount); pulseT[k] = 0; pulseV[k] = 0.35 + prnd() * 0.7; pulseSize[k] = 5 + prnd() * 4; };
  for (let k = 0; k < PULSES; k++) { respawn(k); pulseT[k] = prnd(); }
  const pulseGeo = new BufferGeometry();
  pulseGeo.setAttribute("position", new BufferAttribute(pulsePos, 3));
  pulseGeo.setAttribute("aSize", new BufferAttribute(pulseSize, 1));
  const pulseMat = new ShaderMaterial({
    vertexShader: PULSE_VERT, fragmentShader: PULSE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uPx: px, uReveal: { value: 0 }, uColor: { value: BLUE } },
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

  /* ---------- sizing ---------- */
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole brain in frame for narrow hosts
    camHome.z = w / h < 1 ? 5.0 / Math.min(1, (w / h) * 1.15) : 6.1;
    camera.updateProjectionMatrix();
    px.value = (dpr * h) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  d.add(() => ro.disconnect());

  /* ---------- interaction ---------- */
  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  if (!opts.reducedMotion) {
    d.on(window, "pointermove", (e) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2;
      target.y = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  /* ---------- loop ---------- */
  const t0 = performance.now();
  let raf = 0, last = t0, running = false, visible = true, tabVisible = !document.hidden;
  const draw = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const el = (now - t0) / 1000;
    const reveal = opts.reducedMotion ? 1 : 1 - Math.pow(1 - Math.min(1, el / 2.4), 3);
    nodeMat.uniforms.uReveal!.value = reveal; pulseMat.uniforms.uReveal!.value = reveal;
    nodeMat.uniforms.uTime!.value = el;
    lineMat.opacity = 0.16 * reveal;
    cur.x += (target.x - cur.x) * 0.04; cur.y += (target.y - cur.y) * 0.04;
    group.rotation.y = (opts.reducedMotion ? -0.5 : -0.5 + el * 0.07) + cur.x * 0.55;
    group.rotation.x = cur.y * 0.22;
    camera.position.lerpVectors(camHome.clone().multiplyScalar(1.5), camHome, reveal);
    camera.lookAt(0, 0, 0);
    if (!opts.reducedMotion) updatePulses(dt);
    renderer.render(scene, camera);
  };
  const frame = (now: number) => { raf = requestAnimationFrame(frame); draw(now); };
  const sync = () => {
    const should = visible && tabVisible && !opts.reducedMotion;
    if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!should && running) { running = false; cancelAnimationFrame(raf); }
  };
  const io = new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; sync(); }, { threshold: 0.01 });
  io.observe(host);
  d.add(() => io.disconnect());
  d.on(document, "visibilitychange", () => { tabVisible = !document.hidden; sync(); });

  if (opts.reducedMotion) draw(performance.now() + 5000); else sync();

  // context loss: stop cleanly instead of spinning on a dead context
  d.on(canvas, "webglcontextlost", (e: Event) => { e.preventDefault(); running = false; cancelAnimationFrame(raf); });

  return {
    destroy() {
      running = false; cancelAnimationFrame(raf); d.dispose();
      nodeGeo.dispose(); lineGeo.dispose(); pulseGeo.dispose(); nodeMat.dispose(); lineMat.dispose(); pulseMat.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
