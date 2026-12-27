import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from "three";
import { Disposer } from "../lib/dom";
import { fetchBrainData } from "./data";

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
/* ---------- the model ----------
 * A real brain: public/Assets/brain.bin, built by tools/build-brain-model.mjs from the CC0 "Brain and Skull" model
 * (https://opengameart.org/content/brain-and-skull, made over MRI data), subdivided and packed. Coordinates:
 * x = left/right, y = up, z = front (+) to back (−). */
export interface BrainMesh { geometry: BufferGeometry; surface: Float32Array; surfaceCount: number }

export async function loadBrainMesh(url: string): Promise<BrainMesh> {
  const data = await fetchBrainData(url);
  const n = data.fold.length, posArr = data.pos, fold = data.fold, idx = data.idx;

  const indexed = new BufferGeometry();
  indexed.setAttribute("position", new BufferAttribute(posArr, 3));
  indexed.setAttribute("aFold", new BufferAttribute(fold, 1));
  indexed.setIndex(new BufferAttribute(idx, 1));
  indexed.computeVertexNormals();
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

  // anchor points for the section hotspots: the visible (right-hand) side of the brain
  const keep: number[] = [];
  for (let i = 0; i < n; i++) if ((posArr[i * 3] as number) > 0.2) keep.push(i);
  const surface = new Float32Array(keep.length * 3);
  keep.forEach((v, i) => { surface[i * 3] = posArr[v * 3] as number; surface[i * 3 + 1] = posArr[v * 3 + 1] as number; surface[i * 3 + 2] = posArr[v * 3 + 2] as number; });
  return { geometry, surface, surfaceCount: keep.length };
}

/* ---------- shaders ----------
 * `uIntro` (1 → 0) assembles the brain from scattered facets when the page opens. `uHover` (0 → 1) blows the facets near
 * the cursor apart and they merge back when it leaves. */
const VERT = /* glsl */ `
  attribute float aFold; attribute vec3 aCenter; attribute vec3 aDir; attribute float aSpin;
  uniform float uIntro, uHover, uAspect, uRadius; uniform vec2 uMouse;
  varying vec3 vN; varying vec3 vV; varying float vFold; varying float vFade; varying vec3 vPos;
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
    vFold = aFold; vFade = clamp(amt * 0.6, 0.0, 0.85);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uBase, uRim; uniform float uReveal, uTime, uSweep;
  varying vec3 vN; varying vec3 vV; varying float vFold; varying float vFade; varying vec3 vPos;
  void main() {
    if (vPos.y > uSweep) discard;                                             // the opening scan: the brain is drawn from the bottom up
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vV);
    vec3 key = normalize(vec3(-0.5, 0.65, 0.75));
    // hollow, glass-like look: only edges, folds and a faint skin glow, so the far side shows through
    float fres = pow(1.0 - abs(dot(n, v)), 2.0);
    float sulcus = 1.0 - smoothstep(0.0, 0.42, vFold);                          // the creases glow like etched lines
    float crown = smoothstep(0.55, 1.0, vFold);
    float spec = pow(max(dot(reflect(-key, n), v), 0.0), 30.0);
    float g = fres * 0.62 + sulcus * (0.07 + 0.2 * fres) + crown * 0.012 + spec * 0.12;
    float band = pow(max(0.0, sin(vPos.z * 1.7 + vPos.y * 1.1 - uTime * 0.8)), 28.0);
    g += band * 0.03;
    float scan = smoothstep(0.16, 0.0, uSweep - vPos.y);                        // bright front of the opening scan
    vec3 col = (uBase * g + uRim * scan * (0.35 + fres)) * uReveal * (1.0 - vFade * 0.6);
    gl_FragColor = vec4(col, 1.0);
  }`;

const BASE = new Color("#f2f2f2");
const RIM = new Color("#ffffff");
const BASE_YAW = -Math.PI / 2 + 0.28;     // lateral view: the front of the brain points toward the text
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export async function mountBrain(canvas: HTMLCanvasElement, host: HTMLElement, opts: BrainOptions): Promise<BrainHandle> {
  const mesh = await loadBrainMesh("/Assets/brain.bin");
  const d = new Disposer();
  const renderer = new WebGLRenderer({ canvas, antialias: !opts.lite, alpha: true, powerPreference: "high-performance" });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.lite ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  const camHome = new Vector3(0, 0.05, 7.2);
  camera.position.copy(camHome).multiplyScalar(1.5);

  const group = new Group();
  scene.add(group);

  const shared = { uIntro: { value: 1 }, uHover: { value: 0 }, uAspect: { value: 1 }, uRadius: { value: 0.6 }, uMouse: { value: new Vector2(9, 9) } };
  const material = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { ...shared, uReveal: { value: 0 }, uTime: { value: 0 }, uSweep: { value: -2 }, uBase: { value: BASE }, uRim: { value: RIM } },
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
      s.el.classList.toggle("on", reveal > 0.92 && material.uniforms.uSweep!.value > 1.45);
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
    const scanT = opts.reducedMotion ? 1 : Math.min(1, Math.max(0, (el - 0.15) / 2.7));
    const sweep = -1.1 + (scanT * scanT * (3 - 2 * scanT)) * 2.7;              // eased, bottom to top
    material.uniforms.uSweep!.value = sweep;
    shared.uIntro.value = 0;
    material.uniforms.uReveal!.value = reveal; material.uniforms.uTime!.value = el;
    // scatter eases in quickly and merges back more slowly
    const k = 1 - Math.exp(-dt * (hoverTarget > shared.uHover.value ? 7 : 3.2));
    shared.uHover.value += (hoverTarget - shared.uHover.value) * k;
    const mk = 1 - Math.exp(-dt * 16);
    shared.uMouse.value.x += (pointer.x - shared.uMouse.value.x) * (shared.uMouse.value.x > 5 ? 1 : mk);
    shared.uMouse.value.y += (pointer.y - shared.uMouse.value.y) * (shared.uMouse.value.y > 5 ? 1 : mk);
    cur.x += (target.x - cur.x) * 0.045; cur.y += (target.y - cur.y) * 0.045;
    const sway = opts.reducedMotion ? 0 : Math.sin(el * 0.22) * 0.1;
    const turn = opts.reducedMotion ? 0 : (1 - easeOut(el / 3.2)) * 0.9;           // settles into the side view while it is drawn
    group.rotation.y = BASE_YAW + sway + cur.x * 0.2 + turn;
    group.rotation.x = 0.04 + cur.y * 0.08;
    camera.position.lerpVectors(camHome.clone().multiplyScalar(1.5), camHome, reveal);
    camera.lookAt(0, -0.12, 0);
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
    camHome.z = W / H < 1 ? 6.6 / Math.min(1, (W / H) * 1.12) : W < 560 ? 5.7 : 8.4;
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
