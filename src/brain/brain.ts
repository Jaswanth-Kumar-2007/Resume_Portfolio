import { BufferAttribute, BufferGeometry, Color, Group, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from "three";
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
const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth 3D value noise in [0, 1]. */
function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}

/** 1 on a gyral crest, 0 at the bottom of a sulcus. Sulci are the thin contour lines of a domain-warped noise field,
 *  which winds like real cortical folding instead of forming regular bumps. */
function gyrus(x: number, y: number, z: number): number {
  // long winding bands (like real gyri) instead of blobs: a stripe phase bent by two octaves of noise
  const w1 = vnoise(x * 1.3 + 41.3, y * 1.3 + 12.7, z * 1.3 + 25.1) - 0.5;
  const w2 = vnoise(x * 2.7 + 7.7, y * 2.7 + 3.1, z * 2.7 + 8.4) - 0.5;
  const w3 = vnoise(x * 0.8 + 3.3, y * 0.8 + 9.1, z * 0.8 + 1.9) - 0.5;
  const dirMix = 0.5 + 0.9 * w3;                                  // the stripe direction drifts across the surface
  const phase = 2.6 * (z * (0.55 + dirMix * 0.5) + y * (0.95 - dirMix * 0.45) + x * 0.35) + 3.4 * w1 + 1.6 * w2;
  const t = phase - Math.floor(phase), d = Math.min(t, 1 - t);    // d: distance to the nearest sulcus (0 .. 0.5)
  return 1 - Math.exp(-((d / 0.1) ** 2));
}

/* ---------- procedural brain ----------
 * Coordinates: x = left/right, y = up, z = front (+) to back (−). Two folded hemispheres built from UV spheres whose
 * axis runs front-to-back (so the grid lines read as a quad mesh seen from the side), a cerebellum with folia and a
 * brainstem. Everything is merged into one indexed geometry. */
interface Raw { pos: number[]; uv: number[]; grid: number[]; fold: number[]; idx: number[] }

function hemisphere(raw: Raw, side: 1 | -1, U: number, V: number): void {
  const base = raw.pos.length / 3;
  for (let j = 0; j <= V; j++) {
    const th = (j / V) * Math.PI;
    for (let i = 0; i <= U; i++) {
      const ph = (i / U) * Math.PI * 2;
      const dx = Math.sin(th) * Math.cos(ph), dy = Math.sin(th) * Math.sin(ph), dz = Math.cos(th);
      const lateral = dx * side;                                                   // > 0: outer surface, < 0: medial wall
      let y = dy * 0.8;
      const z = dz * 1.34;
      y *= 0.64 + 0.36 * smooth(-0.34, 0.34, y);                                    // flatter underside, blended so no crease forms at the equator
      const zf = z / 1.34;
      const taper = zf < -0.35 ? 1 - 0.22 * ((-zf - 0.35) / 0.65) : 1;             // narrowing occipital pole
      const frontal = zf > 0.5 ? 1 - 0.1 * ((zf - 0.5) / 0.5) : 1;
      const tb = Math.exp(-(((y + 0.36) / 0.27) ** 2 + ((z - 0.12) / 0.56) ** 2)); // temporal lobe bulge
      const sylv = Math.exp(-(((y - (-0.08 - z * 0.16 + 0.14 * z * z)) / 0.09) ** 2)) * smooth(-0.7, -0.2, z) * smooth(1.0, 0.6, z); // lateral fissure
      const px = (lateral > 0 ? lateral * 0.72 * (1 + 0.1 * tb) : lateral * 0.72 * 0.26) * taper * frontal;
      const g = gyrus(Math.abs(px) * 1.35 + 0.31, y * 1.3 + 0.4, z * 1.12 + (side > 0 ? 0 : 3.7));
      const wide = lateral > 0 ? 1 : 0.35;                                         // keep the medial wall calm
      const k = (1 - 0.1 * (1 - g) * wide + 0.02 * g * wide) * (1 - 0.12 * sylv * Math.max(0, lateral));
      const yy = (y - 0.15 * tb * (0.3 + 0.7 * smooth(0.25, -0.25, dy))) * k * taper * frontal;
      raw.pos.push(side * (0.31 + px * k) , yy + 0.06, z * k);
      raw.uv.push(i, j);
      raw.grid.push(lateral > -0.15 ? 1 : 0);
      raw.fold.push(g);
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = base + j * (U + 1) + i, b = a + 1, c = a + (U + 1), d = c + 1;
    if (side > 0) raw.idx.push(a, c, b, b, c, d); else raw.idx.push(a, b, c, b, d, c);
  }
}

function cerebellum(raw: Raw, U: number, V: number): void {
  const base = raw.pos.length / 3;
  for (let j = 0; j <= V; j++) {
    const th = (j / V) * Math.PI;
    for (let i = 0; i <= U; i++) {
      const ph = (i / U) * Math.PI * 2;
      const dx = Math.sin(th) * Math.cos(ph), dy = Math.cos(th), dz = Math.sin(th) * Math.sin(ph);
      const folia = 1 + 0.012 * Math.sin(dy * 44 + Math.sin(dx * 3) * 1.2);
      raw.pos.push(dx * 0.4 * folia, dy * 0.17 * folia - 0.6, dz * 0.27 * folia - 0.9);
      raw.uv.push(i, j); raw.grid.push(0); raw.fold.push(0.8 + 0.2 * Math.sin(dy * 44 + Math.sin(dx * 3) * 1.2));
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = base + j * (U + 1) + i, b = a + 1, c = a + (U + 1), d = c + 1;
    raw.idx.push(a, b, c, b, d, c);
  }
}

function stem(raw: Raw, U: number, V: number): void {
  const base = raw.pos.length / 3;
  for (let j = 0; j <= V; j++) {
    const t = j / V, rad = 0.075 - 0.025 * t;
    const cx = 0, cy = -0.46 - t * 0.42, cz = -0.3 - t * 0.2;
    for (let i = 0; i <= U; i++) {
      const a = (i / U) * Math.PI * 2;
      raw.pos.push(cx + Math.cos(a) * rad * 1.05, cy, cz + Math.sin(a) * rad);
      raw.uv.push(i, j); raw.grid.push(0); raw.fold.push(1);
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = base + j * (U + 1) + i, b = a + 1, c = a + (U + 1), d = c + 1;
    raw.idx.push(a, c, b, b, c, d);
  }
}

export interface BrainMesh { geometry: BufferGeometry; surface: Float32Array; surfaceCount: number }

export function buildBrainMesh(lite: boolean): BrainMesh {
  const raw: Raw = { pos: [], uv: [], grid: [], fold: [], idx: [] };
  const U = lite ? 96 : 176, V = lite ? 64 : 116;
  hemisphere(raw, 1, U, V);
  const cortexVerts = raw.pos.length / 3;
  hemisphere(raw, -1, U, V);
  cerebellum(raw, lite ? 44 : 64, lite ? 30 : 44);
  stem(raw, 28, 18);

  const indexed = new BufferGeometry();
  indexed.setAttribute("position", new BufferAttribute(Float32Array.from(raw.pos), 3));
  indexed.setAttribute("aUv", new BufferAttribute(Float32Array.from(raw.uv), 2));
  indexed.setAttribute("aGrid", new BufferAttribute(Float32Array.from(raw.grid), 1));
  indexed.setAttribute("aFold", new BufferAttribute(Float32Array.from(raw.fold), 1));
  indexed.setIndex(raw.idx);
  indexed.computeVertexNormals();
  {                                                                                // average normals of coincident vertices so UV seams and poles shade smoothly
    const P = indexed.getAttribute("position") as BufferAttribute, N = indexed.getAttribute("normal") as BufferAttribute;
    const acc = new Map<string, [number, number, number]>();
    const key = (i: number) => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
    for (let i = 0; i < P.count; i++) { const k = key(i), a = acc.get(k) ?? [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(k, a); }
    for (let i = 0; i < P.count; i++) { const a = acc.get(key(i)) as [number, number, number], l = Math.hypot(a[0], a[1], a[2]) || 1; N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  }
  const geometry = indexed.toNonIndexed();                                         // each face becomes its own shard when it scatters
  indexed.dispose();

  const tris = geometry.getAttribute("position").count / 3;
  const pos = geometry.getAttribute("position") as BufferAttribute;
  const center = new Float32Array(tris * 9), dir = new Float32Array(tris * 9), spin = new Float32Array(tris * 3);
  const rnd = mulberry(5);
  for (let t = 0; t < tris; t++) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { cx += pos.getX(t * 3 + k); cy += pos.getY(t * 3 + k); cz += pos.getZ(t * 3 + k); }
    cx /= 3; cy /= 3; cz /= 3;
    const l = Math.hypot(cx, cy, cz) || 1;
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u), m = 0.55 + rnd() * 0.95;
    const dx = (r * Math.cos(th) + (cx / l) * 0.8) * m, dy = (u + (cy / l) * 0.8) * m, dz = (r * Math.sin(th) + (cz / l) * 0.8) * m;
    const sp = rnd() * 6.28;
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3;
      center[o] = cx; center[o + 1] = cy; center[o + 2] = cz;
      dir[o] = dx; dir[o + 1] = dy; dir[o + 2] = dz;
      spin[t * 3 + k] = sp;
    }
  }
  geometry.setAttribute("aCenter", new BufferAttribute(center, 3));
  geometry.setAttribute("aDir", new BufferAttribute(dir, 3));
  geometry.setAttribute("aSpin", new BufferAttribute(spin, 1));

  // right-hemisphere surface points (for hotspot anchors) in indexed order
  const surface = Float32Array.from(raw.pos.slice(0, cortexVerts * 3));
  return { geometry, surface, surfaceCount: cortexVerts };
}

/* ---------- shaders ----------
 * `uIntro` (1 → 0) assembles the brain from scattered facets when the page opens. `uHover` (0 → 1) blows the facets near
 * the cursor apart and they merge back when it leaves. */
const VERT = /* glsl */ `
  attribute vec2 aUv; attribute float aGrid; attribute float aFold; attribute vec3 aCenter; attribute vec3 aDir; attribute float aSpin;
  uniform float uIntro, uHover, uAspect, uRadius; uniform vec2 uMouse; uniform vec2 uGrid;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vGrid; varying float vFold; varying float vFade; varying vec3 vPos;
  mat3 rotAxis(vec3 a, float t) {
    float s = sin(t), c = cos(t), o = 1.0 - c;
    return mat3(o*a.x*a.x + c, o*a.x*a.y + s*a.z, o*a.z*a.x - s*a.y,
                o*a.x*a.y - s*a.z, o*a.y*a.y + c, o*a.y*a.z + s*a.x,
                o*a.z*a.x + s*a.y, o*a.y*a.z - s*a.x, o*a.z*a.z + c);
  }
  void main() {
    vec4 cc = projectionMatrix * modelViewMatrix * vec4(aCenter, 1.0);
    vec2 ndc = cc.xy / cc.w; ndc.x *= uAspect;
    float near = smoothstep(uRadius, 0.0, distance(ndc, uMouse));
    float amt = near * 1.45 * uHover + 0.02 * uHover + uIntro * 2.6;
    vec3 local = position - aCenter;
    float ang = amt * (1.2 + aSpin * 0.35);
    vec3 p = aCenter + rotAxis(normalize(aDir + 0.001), ang) * local * (1.0 - min(0.5, amt * 0.22)) + aDir * amt;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    vPos = position;
    vUv = aUv; vGrid = aGrid; vFold = aFold; vFade = clamp(amt * 0.6, 0.0, 0.85);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uBase, uRim, uLine; uniform float uReveal, uTime; uniform vec2 uGrid;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vGrid; varying float vFold; varying float vFade; varying vec3 vPos;
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    vec3 key = normalize(vec3(-0.5, 0.65, 0.75)), fill = normalize(vec3(0.7, -0.1, 0.5)), back = normalize(vec3(0.2, 0.5, -0.9));
    float dif = max(dot(n, key), 0.0) * 0.8 + max(dot(n, fill), 0.0) * 0.2;
    float fres = pow(1.0 - max(dot(n, v), 0.0), 1.8);
    float crevice = 1.0 - smoothstep(0.0, 0.5, vFold);                       // dark, deep sulci
    float flank = smoothstep(0.05, 0.45, vFold) * (1.0 - smoothstep(0.55, 1.0, vFold)); // glossy edge of each gyrus
    float spec = pow(max(dot(reflect(-key, n), v), 0.0), 38.0);
    vec3 col = uBase * (0.07 + 0.5 * dif) * mix(0.35, 1.0, smoothstep(0.1, 0.8, vFold));
    col += uRim * (fres * (0.55 + 0.6 * max(dot(n, back), 0.0)) + flank * (0.1 + 0.55 * fres) + spec * 0.55);
    col *= 1.0 - 0.55 * crevice;
    // faint quad-mesh lines drawn on the mesh edges
    vec2 g = abs(fract(vUv - 0.5) - 0.5) / max(fwidth(vUv), vec2(1e-4));
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    float dens = max(fwidth(vUv.x), fwidth(vUv.y));
    line *= 1.0 - smoothstep(0.1, 0.28, dens);
    col = mix(col, col + uRim * 0.35, line * 0.08 * vGrid);
    float ao = 1.0;
    // a band of white light sweeps across the cortex and lights the mesh lines as it passes
    float band = pow(max(0.0, sin(vPos.z * 1.7 + vPos.y * 1.1 - uTime * 0.8)), 28.0);
    col += vec3(1.0) * (line * vGrid * band * 0.12 + band * 0.025) * (1.0 - vFade);
    float a = uReveal * (1.0 - vFade * 0.55);
    gl_FragColor = vec4(col, a);
  }`;

const BASE = new Color("#e4e4e4");
const RIM = new Color("#ffffff");
const LINEC = new Color("#202326");
const BASE_YAW = -Math.PI / 2 + 0.28;     // lateral view: the front of the brain points toward the text
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export function mountBrain(canvas: HTMLCanvasElement, host: HTMLElement, opts: BrainOptions): BrainHandle {
  const d = new Disposer();
  const renderer = new WebGLRenderer({ canvas, antialias: !opts.lite, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.lite ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  const camHome = new Vector3(0, 0.05, 7.2);
  camera.position.copy(camHome).multiplyScalar(1.5);

  const mesh = buildBrainMesh(opts.lite);
  const group = new Group();
  scene.add(group);

  const shared = { uIntro: { value: 1 }, uHover: { value: 0 }, uAspect: { value: 1 }, uRadius: { value: 0.6 }, uMouse: { value: new Vector2(9, 9) } };
  const material = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true,
    uniforms: { ...shared, uReveal: { value: 0 }, uTime: { value: 0 }, uBase: { value: BASE }, uRim: { value: RIM }, uLine: { value: LINEC }, uGrid: { value: new Vector2(1, 1) } },
  });
  const brain = new Mesh(mesh.geometry, material);
  brain.frustumCulled = false;
  group.add(brain);

  /* hotspots: the surface vertex nearest each target on the visible (right) hemisphere */
  const anchors = opts.hotspots.map((h) => {
    let best = 0, bd = Infinity;
    const [tx, ty, tz] = h.target;
    for (let i = 0; i < mesh.surfaceCount; i++) {
      const x = mesh.surface[i * 3] as number, y = mesh.surface[i * 3 + 1] as number, z = mesh.surface[i * 3 + 2] as number;
      const dd = (x - tx) ** 2 + (y - ty) ** 2 + (z - tz) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
    return best;
  });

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
      world.set(mesh.surface[k] as number, mesh.surface[k + 1] as number, mesh.surface[k + 2] as number);
      world.applyMatrix4(group.matrixWorld);
      s.facing = world.z > -0.3;                       // the near side of the brain has the larger z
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
    const reveal = opts.reducedMotion ? 1 : easeOut(el / 1.6);
    const intro = opts.reducedMotion ? 0 : 1 - easeOut(el / 3.4);
    shared.uIntro.value = intro;
    material.uniforms.uReveal!.value = reveal; material.uniforms.uTime!.value = el;
    // scatter eases in quickly and merges back more slowly
    const k = 1 - Math.exp(-dt * (hoverTarget > shared.uHover.value ? 7 : 3.2));
    shared.uHover.value += (hoverTarget - shared.uHover.value) * k;
    const mk = 1 - Math.exp(-dt * 16);
    shared.uMouse.value.x += (pointer.x - shared.uMouse.value.x) * (shared.uMouse.value.x > 5 ? 1 : mk);
    shared.uMouse.value.y += (pointer.y - shared.uMouse.value.y) * (shared.uMouse.value.y > 5 ? 1 : mk);
    cur.x += (target.x - cur.x) * 0.045; cur.y += (target.y - cur.y) * 0.045;
    const sway = opts.reducedMotion ? 0 : Math.sin(el * 0.22) * 0.1;
    group.rotation.y = BASE_YAW + sway + cur.x * 0.2;
    group.rotation.x = 0.04 + cur.y * 0.08;
    camera.position.lerpVectors(camHome.clone().multiplyScalar(1.5), camHome, reveal);
    camera.lookAt(0, -0.05, 0);
    renderer.render(scene, camera);
    placeSpots(reveal);
  }

  const syncHover = () => { hoverTarget = pointer.inside ? (hover >= 0 ? 0.22 : 1) : 0; if (opts.reducedMotion) hoverTarget = 0; };
  const setHover = (i: number) => {
    if (i === hover) return;
    if (hover >= 0) spots[hover]?.el.classList.remove("hover");
    hover = i;
    if (i >= 0) spots[i]?.el.classList.add("hover");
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
    camHome.z = W / H < 1 ? 6.6 / Math.min(1, (W / H) * 1.12) : W < 560 ? 6.0 : 7.2;
    camera.updateProjectionMatrix();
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
      mesh.geometry.dispose(); material.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
