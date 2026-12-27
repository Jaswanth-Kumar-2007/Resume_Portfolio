import { $, h, prefersReducedMotion } from "../lib/dom";
import { linkSkills } from "../lib/skills";
import type { Profile, Project, SkillGroup, SkillItem } from "../types";

const NS = "http://www.w3.org/2000/svg";
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};
const S = 760, C = S / 2, R1 = 100, R2 = 190, R3 = 268;
const pt = (a: number, r: number): [number, number] => [C + Math.cos(a) * r, C + Math.sin(a) * r];
const curve = (x1: number, y1: number, x2: number, y2: number, bend = 0.18): string => {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${(mx + (C - mx) * bend).toFixed(1)} ${(my + (C - my) * bend).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};

/**
 * Three rings: you → skill areas → skills, plus the projects where you practised each skill (outer ring).
 * Position encodes grouping only. Solid = used in a project, dashed = still learning. Never a level.
 */
export function renderSkills(p: Profile, projects: Project[]): void {
  const groups: SkillGroup[] = p.skills.filter((g) => g.items.length > 0);
  const links = linkSkills(groups, projects);
  const linked = projects.filter((x) => links.byProject.has(x.repo));
  const root = $("#skills-root");
  const reduce = prefersReducedMotion();

  const detail = h("div", { class: "skill-detail", "aria-live": "polite" }, h("p", { class: "muted" }, "Hover, tap or focus a skill or project to see how they connect."));
  const g = svg("svg", { viewBox: `-70 -10 ${S + 140} ${S + 20}`, class: "skill-map", role: "group", "aria-label": "Skills, grouped by area and linked to the projects where they were practised" });
  const gLinks = svg("g"), gSkillProj = svg("g"), gNodes = svg("g");
  g.append(gLinks, gSkillProj, gNodes);
  for (const r of [R1, R2, R3]) g.insertBefore(svg("circle", { cx: C, cy: C, r, class: "sk-ring" }), gLinks);
  gNodes.append(svg("circle", { cx: C, cy: C, r: 30, class: "sk-hub" }));
  const hubT = svg("text", { x: C, y: C + 4, class: "sk-hub-text", "text-anchor": "middle" }); hubT.textContent = "JK"; gNodes.append(hubT);

  type Node = { el: SVGElement; kind: "group" | "skill" | "project"; id: string; group?: string; related: Set<string> };
  const nodes: Node[] = [];
  const skillPos = new Map<string, [number, number]>();
  const skillEls = new Map<string, SVGElement>();

  const activate = (ids: Set<string> | null, line: string | null) => {
    nodes.forEach((n) => n.el.classList.toggle("dim", ids !== null && !ids.has(n.id)));
    g.querySelectorAll<SVGElement>("[data-edge]").forEach((e) => {
      const on = line !== null && (e.dataset.edge ?? "").split("|").includes(line);
      e.classList.toggle("hot", on);
      e.classList.toggle("dim", line !== null && !on);
    });
    root.querySelectorAll<HTMLElement>(".sk-cat").forEach((c) => c.classList.toggle("on", ids !== null && [...ids].some((i) => c.dataset.cat === i)));
    root.querySelectorAll<HTMLElement>(".sk-li").forEach((c) => c.classList.toggle("on", line === c.dataset.skill));
  };

  // skill areas and skills
  const arcPer = (Math.PI * 2) / groups.length;
  groups.forEach((grp, gi) => {
    const a0 = gi * arcPer - Math.PI / 2 + arcPer / 2;
    const [gx, gy] = pt(a0, R1);
    gLinks.append(svg("path", { d: curve(C, C, gx, gy, 0), class: "sk-edge", "data-edge": `cat:${grp.id}` }));
    const gn = svg("g", { class: "sk-node sk-group", tabindex: 0, role: "button", "aria-label": `${grp.label}: ${grp.items.length} skills` });
    gn.append(svg("circle", { cx: gx, cy: gy, r: 22, class: "hit" }), svg("circle", { cx: gx, cy: gy, r: 13 }));
    const t = svg("text", { x: gx, y: gy + (Math.sin(a0) > 0.2 ? 30 : -21), "text-anchor": "middle", class: "sk-label sk-label-group" });
    t.textContent = grp.label.replace(/ and .*/, "").replace("Programming languages", "Languages").replace("Developer tools", "Dev tools");
    gn.append(t);
    const gRelated = new Set<string>([grp.id, ...grp.items.map((i) => i.name), ...grp.items.flatMap((i) => (links.bySkill.get(i.name) ?? []).map((q) => q.repo))]);
    const nodeG: Node = { el: gn, kind: "group", id: grp.id, related: gRelated };
    nodes.push(nodeG);
    const onG = () => { detail.replaceChildren(h("p", { class: "sd-group" }, "Skill area"), h("h3", {}, grp.label), h("p", { class: "muted" }, grp.items.map((i) => i.name).join(" · "))); activate(gRelated, `cat:${grp.id}`); };
    gn.addEventListener("pointerenter", onG); gn.addEventListener("focus", onG); gn.addEventListener("click", onG);
    gNodes.append(gn);

    const span = Math.min(arcPer * 0.86, 0.19 * grp.items.length);
    grp.items.forEach((item: SkillItem, ii) => {
      const off = grp.items.length === 1 ? 0 : (ii / (grp.items.length - 1) - 0.5) * span;
      const a = a0 + off, rr = R2 + (grp.items.length > 3 && ii % 2 ? 20 : 0);
      const [x, y] = pt(a, rr);
      skillPos.set(item.name, [x, y]);
      gLinks.append(svg("path", { d: curve(gx, gy, x, y, 0.05), class: "sk-edge", "data-edge": `cat:${grp.id}|skill:${item.name}` }));
      const n = svg("g", { class: `sk-node sk-skill sk-${item.status}`, tabindex: 0, role: "button", "aria-label": `${item.name}, ${item.status === "used" ? "used in a project" : "currently learning"}` });
      n.append(svg("circle", { cx: x, cy: y, r: 17, class: "hit" }), svg("circle", { cx: x, cy: y, r: 7.5 }));
      const lab = svg("text", { x, y: y + (Math.sin(a) > 0 ? 20 : -13), "text-anchor": "middle", class: "sk-label" });
      lab.textContent = item.name.length > 17 ? item.name.slice(0, 16) + "…" : item.name;
      n.append(lab);
      const projs = links.bySkill.get(item.name) ?? [];
      const related = new Set<string>([item.name, grp.id, ...projs.map((q) => q.repo)]);
      nodes.push({ el: n, kind: "skill", id: item.name, group: grp.id, related });
      const onS = () => {
        detail.replaceChildren(
          h("p", { class: "sd-group" }, grp.label), h("h3", {}, item.name),
          h("p", { class: `badge badge-${item.status}` }, item.status === "used" ? "Used in a project" : "Currently learning"),
          h("p", { class: "muted" }, `Where: ${item.evidence}`),
          projs.length ? h("p", {}, "Practised in: ", ...projs.flatMap((q, i) => [i ? ", " : "", h("strong", {}, q.title)])) : h("p", { class: "muted" }, "Not yet linked to a project."));
        activate(related, `skill:${item.name}`);
      };
      n.addEventListener("pointerenter", onS); n.addEventListener("focus", onS); n.addEventListener("click", onS);
      gNodes.append(n); skillEls.set(item.name, n);
    });
  });

  // projects (outer ring) and their links to skills
  linked.forEach((proj, pi) => {
    const a = (pi / Math.max(1, linked.length)) * Math.PI * 2 - Math.PI / 2 + 0.2;
    const [x, y] = pt(a, R3);
    const skillNames = links.byProject.get(proj.repo) ?? [];
    skillNames.forEach((name) => {
      const sp = skillPos.get(name);
      if (sp) gSkillProj.append(svg("path", { d: curve(sp[0], sp[1], x, y, 0.1), class: "sk-edge sk-edge-proj", "data-edge": `skill:${name}|proj:${proj.repo}` }));
    });
    const n = svg("g", { class: "sk-node sk-project", tabindex: 0, role: "button", "aria-label": `Project ${proj.title}` });
    n.append(svg("circle", { cx: x, cy: y, r: 18, class: "hit" }), svg("polygon", { points: `${x},${y - 10} ${x + 10},${y} ${x},${y + 10} ${x - 10},${y}` }));
    const lab = svg("text", { x, y: y + (Math.sin(a) > 0 ? 24 : -16), "text-anchor": Math.cos(a) > 0.3 ? "start" : Math.cos(a) < -0.3 ? "end" : "middle", class: "sk-label sk-label-proj" });
    lab.setAttribute("x", String(x + (Math.cos(a) > 0.3 ? 14 : Math.cos(a) < -0.3 ? -14 : 0)));
    lab.setAttribute("y", String(Math.abs(Math.cos(a)) > 0.3 ? y + 4 : y + (Math.sin(a) > 0 ? 24 : -16)));
    lab.textContent = proj.title.length > 24 ? proj.title.slice(0, 23) + "…" : proj.title;
    n.append(lab);
    const related = new Set<string>([proj.repo, ...skillNames, ...skillNames.map((s) => nodes.find((q) => q.id === s)?.group ?? "")]);
    nodes.push({ el: n, kind: "project", id: proj.repo, related });
    const onP = () => {
      detail.replaceChildren(h("p", { class: "sd-group" }, "Project"), h("h3", {}, proj.title), h("p", { class: "muted" }, proj.summary), h("p", {}, "Skills practised: ", h("strong", {}, skillNames.join(", "))));
      activate(related, `proj:${proj.repo}`);
    };
    n.addEventListener("pointerenter", onP); n.addEventListener("focus", onP); n.addEventListener("click", onP);
    gNodes.append(n);
  });
  g.addEventListener("pointerleave", () => activate(null, null));
  g.addEventListener("focusout", () => activate(null, null));

  if (!reduce) g.classList.add("animate");

  /* readable category list: always available, and the default on small screens */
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

  const mapBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "true" }, "Map");
  const listBtn = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": "false" }, "List");
  const mapWrap = h("div", { class: "skill-map-wrap" }, g, detail);
  const setView = (v: "map" | "list") => {
    root.dataset.view = v;
    mapBtn.setAttribute("aria-selected", String(v === "map")); listBtn.setAttribute("aria-selected", String(v === "list"));
  };
  mapBtn.addEventListener("click", () => setView("map")); listBtn.addEventListener("click", () => setView("list"));
  setView(matchMedia("(max-width: 720px)").matches ? "list" : "map");

  root.replaceChildren(
    h("div", { class: "tabs sk-tabs", role: "tablist", "aria-label": "Skills view" }, mapBtn, listBtn),
    h("div", { class: "skills-grid" }, mapWrap, listView),
    h("p", { class: "muted fine sk-key" }, h("span", { class: "key-dot key-used" }), " used in a project   ", h("span", { class: "key-dot key-learning" }), " still learning   ", h("span", { class: "key-dia" }), " project"),
  );
}
