import { $, h } from "../lib/dom";
import type { Profile, SkillGroup, SkillItem } from "../types";

const NS = "http://www.w3.org/2000/svg";
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/** Radial constellation: centre → skill areas → skills. Position encodes grouping only, never level. */
export function renderSkills(p: Profile): void {
  const groups = p.skills.filter((g) => g.items.length > 0);
  const root = $("#skills-root");
  const detail = h("div", { class: "skill-detail", "aria-live": "polite" }, h("p", { class: "muted" }, "Hover or focus a skill to see where it shows up."));
  const S = 640, C = S / 2, R1 = 100, R2 = 262;

  const g = svg("svg", { viewBox: `0 0 ${S} ${S}`, class: "skill-map", role: "group", "aria-label": "Skills grouped by area" });
  const links = svg("g"); const nodes = svg("g");
  g.append(links, nodes);
  const hub = svg("circle", { cx: C, cy: C, r: 26, class: "sk-hub" });
  const hubText = svg("text", { x: C, y: C + 4, class: "sk-hub-text", "text-anchor": "middle" });
  hubText.textContent = "JK";
  nodes.append(hub, hubText);

  const byGroup = new Map<string, SVGElement[]>();
  const select = (gid: string | null) => {
    root.querySelectorAll<HTMLElement>("[data-group]").forEach((n) => n.classList.toggle("dim", gid !== null && n.dataset.group !== gid));
    root.querySelectorAll<HTMLElement>(".sk-legend-group").forEach((n) => n.classList.toggle("on", n.dataset.group === gid));
  };
  const show = (item: SkillItem, grp: SkillGroup) => {
    detail.replaceChildren(
      h("p", { class: "sd-group" }, grp.label),
      h("h3", {}, item.name),
      h("p", { class: `badge badge-${item.status}` }, item.status === "used" ? "Used in a project" : "Currently learning"),
      h("p", { class: "muted" }, `Seen in: ${item.evidence}`),
    );
    select(grp.id);
  };

  groups.forEach((grp, gi) => {
    const a0 = (gi / groups.length) * Math.PI * 2 - Math.PI / 2;
    const gx = C + Math.cos(a0) * R1, gy = C + Math.sin(a0) * R1;
    const spread = Math.min(0.75, (Math.PI / groups.length) * 0.78);
    const els: SVGElement[] = [];
    links.append(svg("line", { x1: C, y1: C, x2: gx, y2: gy, class: "sk-line", "data-group": grp.id }));
    const gnode = svg("g", { class: "sk-node sk-group", "data-group": grp.id, tabindex: 0, role: "button", "aria-label": `${grp.label}: ${grp.items.length} skills` });
    gnode.append(svg("circle", { cx: gx, cy: gy, r: 12 }));
    const t = svg("text", { x: gx, y: gy + (Math.sin(a0) > 0.3 ? 28 : -20), "text-anchor": "middle", class: "sk-label" });
    t.textContent = grp.label.split(" ")[0] ?? grp.label;
    gnode.append(t);
    const focusGroup = () => { detail.replaceChildren(h("p", { class: "sd-group" }, "Area"), h("h3", {}, grp.label), h("p", { class: "muted" }, grp.items.map((i) => i.name).join(" · "))); select(grp.id); };
    gnode.addEventListener("mouseenter", focusGroup); gnode.addEventListener("focus", focusGroup);
    nodes.append(gnode); els.push(gnode);

    grp.items.forEach((item, ii) => {
      const off = grp.items.length === 1 ? 0 : (ii / (grp.items.length - 1) - 0.5) * 2 * spread;
      const r2 = grp.items.length > 3 && ii % 2 === 1 ? R2 - 46 : R2;
      const x = C + Math.cos(a0 + off) * r2, y = C + Math.sin(a0 + off) * r2;
      links.append(svg("line", { x1: gx, y1: gy, x2: x, y2: y, class: "sk-line", "data-group": grp.id }));
      const n = svg("g", { class: `sk-node sk-skill sk-${item.status}`, "data-group": grp.id, tabindex: 0, role: "button", "aria-label": `${item.name}, ${item.status === "used" ? "used in a project" : "learning"}` });
      n.append(svg("circle", { cx: x, cy: y, r: 7 }));
      const lab = svg("text", { x, y: y + (Math.sin(a0 + off) > 0 ? 20 : -12), "text-anchor": "middle", class: "sk-label" });
      lab.textContent = item.name.length > 18 ? item.name.slice(0, 17) + "…" : item.name;
      n.append(lab);
      n.addEventListener("mouseenter", () => show(item, grp)); n.addEventListener("focus", () => show(item, grp));
      nodes.append(n); els.push(n);
    });
    byGroup.set(grp.id, els);
  });
  g.addEventListener("mouseleave", () => select(null));

  const legend = h("div", { class: "sk-legend" }, ...groups.map((grp) =>
    h("div", { class: "sk-legend-group", "data-group": grp.id },
      h("h3", {}, grp.label),
      h("ul", { class: "chips" }, ...grp.items.map((i) => h("li", { class: `chip chip-${i.status}`, title: i.status === "used" ? "Used in a project" : "Learning" }, i.name))))));
  root.replaceChildren(h("div", { class: "skills-grid" }, h("div", { class: "skill-map-wrap" }, g, detail), legend));
}
