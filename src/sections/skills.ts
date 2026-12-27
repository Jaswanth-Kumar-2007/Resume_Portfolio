import { $, h, prefersReducedMotion } from "../lib/dom";
import { layoutGraph, relatedSet, type GNode } from "../lib/graph3d";
import { linkSkills } from "../lib/skills";
import type { Profile, Project, SkillGroup } from "../types";

const CYAN = "92,236,255", TEAL = "58,200,214", INK = "236,246,250";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mulberry = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

interface PNode { id: string; kind: GNode["kind"] | "ambient"; label: string; status?: "used" | "learning"; r: number; hx: number; hy: number; x: number; y: number; ph: number; sp: number }

/**
 * A plexus: glowing nodes joined by thin lines, laid out by a small force simulation (you → skill areas → skills →
 * projects). Position means grouping only. The unlabeled dim nodes are decoration and carry no data. A filled bright
 * node was used in a project, a hollow one is still being learnt. Never a level. The List tab has the same facts as text.
 */
export function renderSkills(p: Profile, projects: Project[]): void {
  const groups: SkillGroup[] = p.skills.filter((g) => g.items.length > 0);
  const links = linkSkills(groups, projects);
  const graph = layoutGraph(groups, links, projects);
  const root = $("#skills-root");
  const reduce = prefersReducedMotion();

  const base: PNode[] = graph.nodes.map((n) => ({
    id: n.id, kind: n.kind, label: n.label, ...(n.status ? { status: n.status } : {}),
    r: n.kind === "hub" ? 9 : n.kind === "area" ? 6.5 : n.kind === "project" ? 5.5 : 4,
    hx: 0, hy: 0, x: 0, y: 0, ph: 0, sp: 0,
  }));
  const rnd = mulberry(31);
  const AMBIENT = 46;
  const nodes: PNode[] = [...base];
  for (let i = 0; i < AMBIENT; i++) nodes.push({ id: `~${i}`, kind: "ambient", label: "", r: 1.3 + rnd() * 2.6, hx: 0, hy: 0, x: 0, y: 0, ph: 0, sp: 0 });
  nodes.forEach((n) => { n.ph = rnd() * 6.28; n.sp = 0.25 + rnd() * 0.35; });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = graph.edges.map((e) => [byId.get(e.a), byId.get(e.b)] as const).filter((e): e is readonly [PNode, PNode] => !!e[0] && !!e[1]);

  const detail = h("div", { class: "skill-detail", "aria-live": "polite" }, h("p", { class: "muted" }, "Hover or tap a node to see how skills and projects connect."));
  const canvas = h("canvas", { class: "skill-canvas", tabindex: 0, role: "img", "aria-label": "Network of skills grouped by area and linked to the projects where they were practised. The List tab has the same information as text." });
  const ctx = canvas.getContext("2d");
  let W = 600, H = 520, dpr = 1;
  let hovered: string | null = null, selected: string | null = null;
  let visible = false, raf = 0;
  const mouse = { x: -999, y: -999 };
  const active = () => hovered ?? selected;

  const describe = (n: PNode | undefined) => {
    if (!n || n.kind === "ambient") { detail.replaceChildren(h("p", { class: "muted" }, "Hover or tap a node to see how skills and projects connect.")); return; }
    if (n.kind === "area") {
      const grp = groups.find((g) => g.id === n.id);
      detail.replaceChildren(h("p", { class: "sd-group" }, "Skill area"), h("h3", {}, grp?.label ?? n.label), h("p", { class: "muted" }, (grp?.items ?? []).map((i) => i.name).join(" · ")));
    } else if (n.kind === "skill") {
      const area = graph.nodes.find((g) => g.id === n.id)?.area;
      const grp = groups.find((g) => g.id === area), item = grp?.items.find((i) => i.name === n.id);
      const ps = links.bySkill.get(n.id) ?? [];
      detail.replaceChildren(
        h("p", { class: "sd-group" }, grp?.label ?? ""), h("h3", {}, n.label),
        h("p", { class: `badge badge-${n.status}` }, n.status === "used" ? "Used in a project" : "Currently learning"),
        h("p", { class: "muted" }, `Where: ${item?.evidence ?? ""}`),
        ps.length ? h("p", {}, "Practised in: ", ...ps.flatMap((q, i) => [i ? ", " : "", h("strong", {}, q.title)])) : h("p", { class: "muted" }, "Not yet linked to a project."));
    } else if (n.kind === "project") {
      const pr = projects.find((q) => q.repo === n.id);
      detail.replaceChildren(h("p", { class: "sd-group" }, "Project"), h("h3", {}, n.label), h("p", { class: "muted" }, pr?.summary ?? ""),
        h("p", {}, "Skills practised: ", h("strong", {}, (links.byProject.get(n.id) ?? []).join(", "))),
        h("a", { class: "btn btn-sm", href: pr?.links?.github ?? `https://github.com/${n.id}`, target: "_blank", rel: "noopener noreferrer" }, "Open repository ↗"));
    } else detail.replaceChildren(h("p", { class: "sd-group" }, "You"), h("h3", {}, p.name), h("p", { class: "muted" }, "Everything here links back to what I have actually built or studied."));
  };
  let shown: string | null | undefined;
  const refreshDetail = () => { const a = active(); if (a === shown) return; shown = a; describe(a ? byId.get(a) : undefined); syncList(a); };

  /* ---------- layout: a small force simulation, run once per size ---------- */
  const relax = () => {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H);
    const cnt = groups.length;
    nodes.forEach((n, i) => {
      if (n.kind === "hub") { n.x = cx; n.y = cy; return; }
      const a = n.kind === "area" ? (groups.findIndex((g) => g.id === n.id) / cnt) * Math.PI * 2 - 1.2 : rnd() * 6.28;
      const rad = n.kind === "area" ? R * 0.2 : n.kind === "project" ? R * 0.42 : R * (0.28 + rnd() * 0.18);
      n.x = cx + Math.cos(a + i * 0.01) * rad * (W / R > 1.2 ? 1.5 : 1.1); n.y = cy + Math.sin(a) * rad;
    });
    const rest = (a: PNode, b: PNode) => (a.kind === "hub" || b.kind === "hub" ? R * 0.24 : a.kind === "project" || b.kind === "project" ? R * 0.26 : R * 0.15);
    const vx = new Float32Array(nodes.length), vy = new Float32Array(nodes.length);
    for (let it = 0; it < 320; it++) {
      const cool = 1 - it / 320;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i] as PNode, b = nodes[j] as PNode;
        let dx = a.x - b.x, dy = a.y - b.y; const d2 = dx * dx + dy * dy + 1, d = Math.sqrt(d2);
        const amb = a.kind === "ambient" || b.kind === "ambient";
        const f = ((amb ? 1400 : 11000) / d2) * cool; dx /= d; dy /= d;
        vx[i] = (vx[i] as number) + dx * f; vy[i] = (vy[i] as number) + dy * f; vx[j] = (vx[j] as number) - dx * f; vy[j] = (vy[j] as number) - dy * f;
      }
      for (const [a, b] of edges) {
        const i = nodes.indexOf(a), j = nodes.indexOf(b);
        let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; const f = (d - rest(a, b)) * 0.035 * cool; dx /= d; dy /= d;
        vx[i] = (vx[i] as number) + dx * f; vy[i] = (vy[i] as number) + dy * f; vx[j] = (vx[j] as number) - dx * f; vy[j] = (vy[j] as number) - dy * f;
      }
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i] as PNode;
        if (n.kind === "hub") continue;
        const pull = n.kind === "ambient" ? 0.0006 : 0.0016;
        vx[i] = (vx[i] as number) + (cx - n.x) * pull; vy[i] = (vy[i] as number) + (cy - n.y) * pull;
        n.x += clamp(vx[i] as number, -9, 9); n.y += clamp(vy[i] as number, -9, 9); vx[i] = (vx[i] as number) * 0.55; vy[i] = (vy[i] as number) * 0.55;
        n.x = clamp(n.x, W * 0.12, W * 0.88); n.y = clamp(n.y, 30, H - 30);
      }
    }
    nodes.forEach((n) => { n.hx = n.x; n.hy = n.y; });
  };

  /* ---------- drawing ---------- */
  const render = (now = performance.now()) => {
    if (!ctx) return;
    const t = now / 1000, act = active(), rel = act ? relatedSet(graph, act) : null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const n of nodes) {                                                          // drift home, push away from the cursor
      const drift = reduce ? 0 : 1;
      let tx = n.hx + Math.sin(t * n.sp + n.ph) * 6 * drift, ty = n.hy + Math.cos(t * n.sp * 0.9 + n.ph) * 6 * drift;
      const dx = tx - mouse.x, dy = ty - mouse.y, d = Math.hypot(dx, dy);
      if (d < 120 && !reduce) { const f = (1 - d / 120) ** 2 * 38; tx += (dx / (d || 1)) * f; ty += (dy / (d || 1)) * f; }
      n.x += (tx - n.x) * 0.12; n.y += (ty - n.y) * 0.12;
    }
    const LINK = Math.min(W, H) * 0.2;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {  // proximity lines
      const a = nodes[i] as PNode, b = nodes[j] as PNode, d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > LINK) continue;
      const dim = rel !== null && !(rel.has(a.id) && rel.has(b.id));
      ctx.strokeStyle = `rgba(${TEAL},${(1 - d / LINK) * (dim ? 0.05 : 0.3)})`; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const [a, b] of edges) {                                                      // real relationships, brighter
      const hot = rel !== null && rel.has(a.id) && rel.has(b.id), dim = rel !== null && !hot;
      ctx.strokeStyle = `rgba(${CYAN},${hot ? 0.95 : dim ? 0.1 : 0.5})`; ctx.lineWidth = hot ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    const k = Math.min(1.25, Math.max(0.8, W / 640));
    for (const n of nodes) {
      const on = rel === null || rel.has(n.id), isAct = act === n.id, al = on ? 1 : 0.18;
      const r = n.r * k * (isAct ? 1.45 : 1) * (n.kind === "ambient" ? 1 : 1 + Math.sin(t * 1.6 + n.ph) * 0.05);
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * (n.kind === "ambient" ? 4 : 5));
      g.addColorStop(0, `rgba(${CYAN},${(n.kind === "ambient" ? 0.4 : 0.6) * al})`); g.addColorStop(1, `rgba(${CYAN},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.x, n.y, r * (n.kind === "ambient" ? 4 : 5), 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 7);
      if (n.kind === "skill" && n.status === "learning") { ctx.fillStyle = `rgba(4,10,16,${0.9 * al})`; ctx.fill(); ctx.setLineDash([2.5, 2.5]); ctx.strokeStyle = `rgba(${CYAN},${al})`; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = `rgba(${n.kind === "ambient" ? CYAN : INK},${(n.kind === "ambient" ? 0.7 : 1) * al})`; ctx.fill(); if (n.kind !== "ambient") { ctx.strokeStyle = `rgba(${CYAN},${al})`; ctx.lineWidth = 1.5; ctx.stroke(); } }
      if (n.kind === "ambient") continue;
      const font = n.kind === "project" ? `500 ${14 * k}px "Newsreader Variable", Georgia, serif` : n.kind === "area" ? `600 ${12.5 * k}px "Inter Variable", system-ui, sans-serif` : n.kind === "hub" ? `600 ${11 * k}px "JetBrains Mono Variable", monospace` : `500 ${11.5 * k}px "Inter Variable", system-ui, sans-serif`;
      ctx.font = font;
      if (n.kind === "hub") { ctx.textAlign = "center"; ctx.fillStyle = `rgba(4,10,16,${al})`; ctx.fillText(n.label, n.x, n.y + 3.6 * k); continue; }
      const label = n.label.length > 20 ? n.label.slice(0, 19) + "…" : n.label;
      const gap = r + 9 * k, tw = ctx.measureText(label).width;
      let right = n.x >= W / 2;
      if (right && n.x + gap + tw > W - 6) right = false; else if (!right && n.x - gap - tw < 6) right = true;
      ctx.textAlign = right ? "left" : "right";
      const tx = n.x + (right ? 1 : -1) * gap, ty = n.y + 4 * k;
      ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = `rgba(3,6,12,${0.85 * al})`; ctx.strokeText(label, tx, ty);
      ctx.fillStyle = `rgba(${n.kind === "skill" ? "190,225,232" : INK},${al})`; ctx.fillText(label, tx, ty);
    }
    canvas.style.cursor = hovered ? "pointer" : "default";
  };

  /* ---------- animation ---------- */
  const tick = (now: number) => { raf = requestAnimationFrame(tick); render(now); };
  const sync = () => {
    const should = visible && !document.hidden && root.dataset.view === "map" && !reduce;
    if (should && !raf) raf = requestAnimationFrame(tick);
    else if (!should && raf) { cancelAnimationFrame(raf); raf = 0; render(); }
  };

  const resize = () => {
    const w = canvas.parentElement?.clientWidth ?? 600;
    if (w < 40) return;
    W = Math.floor(w); H = Math.floor(clamp(w * 0.82, 380, 580)); dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    canvas.style.height = `${H}px`;
    relax(); render();
  };

  /* ---------- interaction ---------- */
  const hit = (x: number, y: number, touch: boolean): string | null => {
    let best: string | null = null, bd = Infinity;
    for (const n of nodes) {
      if (n.kind === "ambient") continue;
      const dd = Math.hypot(n.x - x, n.y - y);
      if (dd <= n.r + (touch ? 16 : 11) && dd < bd) { bd = dd; best = n.id; }
    }
    return best;
  };
  const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = local(e);
    if (e.pointerType === "mouse") { mouse.x = x; mouse.y = y; const id = hit(x, y, false); if (id !== hovered) { hovered = id; refreshDetail(); } if (reduce) render(); }
  });
  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse") { const [x, y] = local(e); const id = hit(x, y, false); selected = id === selected ? null : id; refreshDetail(); render(); return; }
    const [x, y] = local(e); const id = hit(x, y, true); selected = id === selected ? null : id; refreshDetail(); render();
  });
  canvas.addEventListener("pointerleave", () => { mouse.x = mouse.y = -999; if (hovered) { hovered = null; refreshDetail(); } render(); });

  /* ---------- readable list: always available, the default on small screens ---------- */
  const listView = h("div", { class: "sk-legend" }, ...groups.map((grp) =>
    h("div", { class: "sk-cat", "data-cat": grp.id },
      h("h3", {}, grp.label),
      h("ul", { class: "sk-items" }, ...grp.items.map((i) => {
        const ps = links.bySkill.get(i.name) ?? [];
        return h("li", { class: `sk-li sk-li-${i.status}`, "data-skill": i.name },
          h("span", { class: "sk-name" }, i.name),
          h("span", { class: `badge badge-${i.status}` }, i.status === "used" ? "used" : "learning"),
          ps.length ? h("span", { class: "muted fine sk-used" }, `in ${ps.map((q) => q.title).join(", ")}`) : h("span", { class: "muted fine sk-used" }, i.evidence));
      })))));
  function syncList(id: string | null): void {
    const n = id ? byId.get(id) : undefined;
    const area = n?.kind === "area" ? n.id : n?.kind === "skill" ? graph.nodes.find((g) => g.id === n.id)?.area : undefined;
    listView.querySelectorAll<HTMLElement>(".sk-cat").forEach((c) => c.classList.toggle("on", !!area && c.dataset.cat === area));
    listView.querySelectorAll<HTMLElement>(".sk-li").forEach((c) => c.classList.toggle("on", n?.kind === "skill" && c.dataset.skill === n.id));
  }

  const mapBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "true" }, "Network");
  const listBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "false" }, "List");
  const mapWrap = h("div", { class: "skill-map-wrap" }, h("div", { class: "skill-stage" }, canvas), detail);
  const setView = (v: "map" | "list") => {
    root.dataset.view = v;
    mapBtn.setAttribute("aria-selected", String(v === "map")); listBtn.setAttribute("aria-selected", String(v === "list"));
    if (v === "map") requestAnimationFrame(resize);
    sync();
  };
  mapBtn.addEventListener("click", () => setView("map")); listBtn.addEventListener("click", () => setView("list"));

  root.replaceChildren(
    h("div", { class: "tabs sk-tabs", role: "tablist", "aria-label": "Skills view" }, mapBtn, listBtn),
    h("div", { class: "skills-grid" }, mapWrap, listView),
    h("p", { class: "muted fine sk-key" }, h("span", { class: "key-dot key-used" }), " used in a project   ", h("span", { class: "key-dot key-learning" }), " still learning   ", "The small unlabeled dots are decoration only."),
  );
  setView(matchMedia("(max-width: 720px)").matches ? "list" : "map");
  new ResizeObserver(resize).observe(canvas.parentElement as Element);
  new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; sync(); }, { threshold: 0.05 }).observe(root);
  document.addEventListener("visibilitychange", sync);
  resize();
}
