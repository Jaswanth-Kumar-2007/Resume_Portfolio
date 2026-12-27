import { $, h, prefersReducedMotion } from "../lib/dom";
import { layoutGraph, projectNode, relatedSet, type GNode, type Graph3D } from "../lib/graph3d";
import { linkSkills } from "../lib/skills";
import type { Profile, Project, SkillGroup } from "../types";

const INK = "244,244,242", SILVER = "161,161,170", BLUE = "59,130,246";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * A rotatable 3D map: you → skill areas → skills → the projects where they were practised.
 * Position encodes grouping only. A filled node was used in a project, a hollow dashed one is still being learnt.
 * Never a level. The List tab shows the same facts as plain text (and is the default on small screens).
 */
export function renderSkills(p: Profile, projects: Project[]): void {
  const groups: SkillGroup[] = p.skills.filter((g) => g.items.length > 0);
  const links = linkSkills(groups, projects);
  const graph: Graph3D = layoutGraph(groups, links, projects);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const root = $("#skills-root");
  const reduce = prefersReducedMotion();

  const detail = h("div", { class: "skill-detail", "aria-live": "polite" }, h("p", { class: "muted" }, "Hover or tap a node to see how skills and projects connect. Drag to rotate."));
  const canvas = h("canvas", { class: "skill-canvas", tabindex: 0, role: "img", "aria-label": "Interactive 3D map of skills grouped by area and linked to the projects where they were practised. The List tab has the same information as text. Arrow keys rotate the map." });
  const toggle = h("button", { class: "btn btn-sm", type: "button", "aria-pressed": String(!reduce) }, reduce ? "Auto-rotate off" : "Pause rotation");
  const reset = h("button", { class: "btn btn-sm btn-ghost", type: "button" }, "Reset view");
  const ctx = canvas.getContext("2d");

  let W = 600, H = 520, dpr = 1;
  const home = { yaw: 0.55, pitch: 0.58 };
  let yaw = home.yaw, pitch = home.pitch, vel = 0;
  let auto = !reduce, hovered: string | null = null, selected: string | null = null, dragging = false, moved = false;
  let visible = false, raf = 0, last = 0;
  let proj = new Map<string, ReturnType<typeof projectNode>>();

  const active = () => hovered ?? selected;
  const unit = () => Math.min(W, H) * 0.158;
  const k = () => Math.min(W, H) / 560;

  const describe = (n: GNode | undefined) => {
    if (!n) { detail.replaceChildren(h("p", { class: "muted" }, "Hover or tap a node to see how skills and projects connect. Drag to rotate.")); return; }
    if (n.kind === "area") {
      const grp = groups.find((g) => g.id === n.id);
      detail.replaceChildren(h("p", { class: "sd-group" }, "Skill area"), h("h3", {}, grp?.label ?? n.label), h("p", { class: "muted" }, (grp?.items ?? []).map((i) => i.name).join(" · ")));
    } else if (n.kind === "skill") {
      const grp = groups.find((g) => g.id === n.area), item = grp?.items.find((i) => i.name === n.id);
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

  /* ---------- drawing ---------- */
  const ring = (c: CanvasRenderingContext2D, plane: "xz" | "yz", r: number, alpha: number) => {
    c.beginPath();
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * Math.PI * 2, a = Math.cos(t) * r, b = Math.sin(t) * r;
      const q = projectNode(plane === "xz" ? { x: a, y: 0, z: b } : { x: 0, y: a, z: b }, yaw, pitch, W / 2, H / 2, unit());
      if (i === 0) c.moveTo(q.sx, q.sy); else c.lineTo(q.sx, q.sy);
    }
    c.strokeStyle = `rgba(${INK},${alpha})`; c.lineWidth = 1; c.stroke();
  };

  const render = (now = performance.now()) => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    proj = new Map(graph.nodes.map((n) => [n.id, projectNode(n, yaw, pitch, W / 2, H / 2, unit())]));
    const act = active(), rel = act ? relatedSet(graph, act) : null;
    const kk = k();
    ring(ctx, "xz", 1.7, 0.08); ring(ctx, "xz", 3.1, 0.055); ring(ctx, "yz", 3.1, 0.04);

    const depthA = (d: number) => clamp(0.5 + d / 6.5, 0.18, 1);
    for (const e of graph.edges) {
      const a = proj.get(e.a), b = proj.get(e.b);
      if (!a || !b) continue;
      const hot = rel !== null && rel.has(e.a) && rel.has(e.b);
      const dim = rel !== null && !hot;
      const isProj = byId.get(e.b)?.kind === "project";
      const al = depthA((a.depth + b.depth) / 2) * (dim ? 0.1 : hot ? 1 : 0.5);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
      ctx.strokeStyle = hot ? `rgba(${BLUE},${al})` : isProj ? `rgba(${BLUE},${al * 0.55})` : `rgba(${INK},${al * 0.4})`;
      ctx.lineWidth = hot ? 1.8 : 1;
      ctx.setLineDash(isProj && !hot ? [3, 4] : hot ? [6, 5] : []);
      ctx.lineDashOffset = hot ? -(now / 40) % 11 : 0;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const order = [...graph.nodes].sort((x, y) => (proj.get(x.id)?.depth ?? 0) - (proj.get(y.id)?.depth ?? 0));
    for (const n of order) {
      const q = proj.get(n.id); if (!q) continue;
      const on = rel === null || rel.has(n.id), isAct = act === n.id;
      const al = depthA(q.depth) * (on ? 1 : 0.16);
      const base = n.kind === "hub" ? 15 : n.kind === "area" ? 10.5 : n.kind === "project" ? 8 : 6;
      const r = base * q.scale * kk * (isAct ? 1.35 : 1);
      if (on && (isAct || n.kind === "area" || n.kind === "hub")) {                      // soft glow
        const g = ctx.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, r * 3.4);
        g.addColorStop(0, `rgba(${isAct ? BLUE : INK},${(isAct ? 0.5 : 0.16) * al})`); g.addColorStop(1, `rgba(${BLUE},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.sx, q.sy, r * 3.4, 0, 7); ctx.fill();
      }
      ctx.lineWidth = 1.4;
      if (n.kind === "project") {
        ctx.beginPath(); ctx.moveTo(q.sx, q.sy - r * 1.3); ctx.lineTo(q.sx + r * 1.3, q.sy); ctx.lineTo(q.sx, q.sy + r * 1.3); ctx.lineTo(q.sx - r * 1.3, q.sy); ctx.closePath();
        ctx.fillStyle = `rgba(${BLUE},${(isAct ? 0.9 : 0.28) * al})`; ctx.fill(); ctx.strokeStyle = `rgba(${BLUE},${al})`; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(q.sx, q.sy, r, 0, 7);
        if (n.kind === "skill" && n.status === "learning") {
          ctx.fillStyle = `rgba(8,9,11,${0.8 * al})`; ctx.fill(); ctx.setLineDash([2.5, 2.5]); ctx.strokeStyle = `rgba(${isAct ? BLUE : SILVER},${al})`; ctx.stroke(); ctx.setLineDash([]);
        } else {
          ctx.fillStyle = isAct ? `rgba(${BLUE},${al})` : n.kind === "skill" ? `rgba(${SILVER},${al})` : `rgba(23,25,29,${al})`; ctx.fill();
          ctx.strokeStyle = `rgba(${n.kind === "skill" ? SILVER : INK},${al})`; ctx.stroke();
        }
      }
      // labels: always for areas, projects and the hub; skills too (dimmed with depth)
      const font = n.kind === "project" ? `500 ${15 * kk}px "Newsreader Variable", Georgia, serif` : n.kind === "area" ? `600 ${13.5 * kk}px "Inter Variable", system-ui, sans-serif` : n.kind === "hub" ? `600 ${12 * kk}px "JetBrains Mono Variable", monospace` : `500 ${12 * kk}px "Inter Variable", system-ui, sans-serif`;
      ctx.font = font;
      if (n.kind === "hub") { ctx.textAlign = "center"; ctx.fillStyle = `rgba(${INK},${al})`; ctx.fillText(n.label, q.sx, q.sy + 4 * kk); continue; }
      if (n.kind === "skill" && !isAct && !(rel && rel.has(n.id)) && q.depth < -0.9) continue;   // far-side skill labels only on demand
      const label = n.label.length > 24 ? n.label.slice(0, 23) + "…" : n.label;
      const gap = r * (n.kind === "project" ? 1.5 : 1.2) + 7 * kk, tw = ctx.measureText(label).width;
      let right = q.sx >= W / 2;
      if (right && q.sx + gap + tw > W - 6) right = false; else if (!right && q.sx - gap - tw < 6) right = true;
      ctx.textAlign = right ? "left" : "right";
      const tx = q.sx + (right ? 1 : -1) * gap, ty = q.sy + 4 * kk;
      ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = `rgba(8,9,11,${0.85 * al})`; ctx.strokeText(label, tx, ty);   // halo keeps overlapping labels legible
      ctx.fillStyle = `rgba(${n.kind === "skill" ? SILVER : INK},${al})`;
      ctx.fillText(label, tx, ty);
    }
    canvas.style.cursor = dragging ? "grabbing" : hovered ? "pointer" : "grab";
  };

  /* ---------- animation ---------- */
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!dragging) { yaw += vel * dt; vel *= Math.pow(0.04, dt); if (auto && !active()) yaw += 0.16 * dt; }
    render(now);
  };
  const sync = () => {
    const should = visible && !document.hidden && root.dataset.view === "map" && (auto || active() !== null || Math.abs(vel) > 0.01 || dragging);
    if (should && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    else if (!should && raf) { cancelAnimationFrame(raf); raf = 0; render(); }
  };

  /* ---------- sizing ---------- */
  const resize = () => {
    const w = canvas.parentElement?.clientWidth ?? 600;
    if (w < 40) return;
    W = Math.floor(w); H = Math.floor(clamp(w * 0.92, 340, 600)); dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    canvas.style.height = `${H}px`;
    render();
  };

  /* ---------- interaction ---------- */
  const hit = (x: number, y: number, touch: boolean): string | null => {
    let best: string | null = null, bd = Infinity;
    for (const n of graph.nodes) {
      const q = proj.get(n.id); if (!q) continue;
      const base = n.kind === "hub" ? 15 : n.kind === "area" ? 10.5 : n.kind === "project" ? 10 : 6;
      const rr = base * q.scale * k() + (touch ? 14 : 9);
      const dd = Math.hypot(q.sx - x, q.sy - y);
      if (dd <= rr && dd - q.depth * 2 < bd) { bd = dd - q.depth * 2; best = n.id; }     // nearer nodes win ties
    }
    return best;
  };
  const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  let lx = 0, ly = 0;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; moved = false; [lx, ly] = local(e); vel = 0;
    canvas.setPointerCapture(e.pointerId); sync();
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = local(e);
    if (dragging) {
      const dx = x - lx, dy = y - ly; lx = x; ly = y;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      yaw += dx * 0.009; vel = dx * 0.009 * 60 * 0.6;
      if (e.pointerType === "mouse") pitch = clamp(pitch + dy * 0.006, -1.1, 1.1);
      render();
    } else if (e.pointerType === "mouse") {
      const id = hit(x, y, false);
      if (id !== hovered) { hovered = id; refreshDetail(); sync(); render(); }
    }
  });
  const end = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (!moved) { const [x, y] = local(e); const id = hit(x, y, e.pointerType !== "mouse"); selected = id === selected ? null : id; hovered = e.pointerType === "mouse" ? id : null; refreshDetail(); }
    sync(); render();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", () => { dragging = false; sync(); });
  canvas.addEventListener("pointerleave", () => { if (hovered) { hovered = null; refreshDetail(); sync(); render(); } });
  canvas.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowLeft" ? [-0.18, 0] : e.key === "ArrowRight" ? [0.18, 0] : e.key === "ArrowUp" ? [0, -0.12] : e.key === "ArrowDown" ? [0, 0.12] : null;
    if (!step) return;
    e.preventDefault(); yaw += step[0] as number; pitch = clamp(pitch + (step[1] as number), -1.1, 1.1); render();
  });
  toggle.addEventListener("click", () => { auto = !auto; toggle.setAttribute("aria-pressed", String(auto)); toggle.textContent = auto ? "Pause rotation" : "Auto-rotate off"; sync(); });
  reset.addEventListener("click", () => { yaw = home.yaw; pitch = home.pitch; vel = 0; selected = null; hovered = null; refreshDetail(); render(); });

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
    const area = n?.kind === "area" ? n.id : n?.kind === "skill" ? n.area : undefined;
    listView.querySelectorAll<HTMLElement>(".sk-cat").forEach((c) => c.classList.toggle("on", !!area && c.dataset.cat === area));
    listView.querySelectorAll<HTMLElement>(".sk-li").forEach((c) => c.classList.toggle("on", n?.kind === "skill" && c.dataset.skill === n.id));
  }

  const mapBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "true" }, "3D map");
  const listBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "false" }, "List");
  const mapWrap = h("div", { class: "skill-map-wrap" }, h("div", { class: "skill-stage" }, canvas), h("div", { class: "sk-controls" }, toggle, reset, h("span", { class: "muted fine" }, "Drag to rotate · hover or tap a node")), detail);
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
    h("p", { class: "muted fine sk-key" }, h("span", { class: "key-dot key-used" }), " used in a project   ", h("span", { class: "key-dot key-learning" }), " still learning   ", h("span", { class: "key-dia" }), " project"),
  );
  setView(matchMedia("(max-width: 720px)").matches ? "list" : "map");
  new ResizeObserver(resize).observe(canvas.parentElement as Element);
  new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; sync(); }, { threshold: 0.05 }).observe(root);
  document.addEventListener("visibilitychange", sync);
  resize();
}
