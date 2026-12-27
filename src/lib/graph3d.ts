import type { Project, SkillGroup } from "../types";
import type { SkillLinks } from "./skills";

export type NodeKind = "hub" | "area" | "skill" | "project";
export interface GNode { id: string; kind: NodeKind; label: string; x: number; y: number; z: number; status?: "used" | "learning"; area?: string }
export interface GEdge { a: string; b: string }
export interface Graph3D { nodes: GNode[]; edges: GEdge[] }
export interface Projected { sx: number; sy: number; scale: number; depth: number }

type V = [number, number, number];

/**
 * Layout in unit space, built to read well while it spins around the vertical axis: you at the centre, skill areas
 * on an orbit around you (alternately above and below the plane), each area's skills fanned outward from it, and
 * projects on an outer orbit in the direction of the skills they practised. Position means grouping only.
 */
export function layoutGraph(groups: SkillGroup[], links: SkillLinks, projects: Project[]): Graph3D {
  const nodes: GNode[] = [{ id: "hub", kind: "hub", label: "JK", x: 0, y: 0, z: 0 }];
  const edges: GEdge[] = [];
  const pos = new Map<string, V>();
  const RA = 1.7, RP = 3.1;
  groups.forEach((g, gi) => {
    const th = (gi / groups.length) * Math.PI * 2 + 0.5;
    const ya = groups.length === 1 ? 0 : gi % 2 ? 0.55 : -0.5;
    const u: V = [Math.cos(th), 0, Math.sin(th)], t: V = [-Math.sin(th), 0, Math.cos(th)];
    const a: V = [u[0] * RA, ya, u[2] * RA];
    pos.set(g.id, a);
    nodes.push({ id: g.id, kind: "area", label: g.label.replace(/ and .*/, "").replace("Programming languages", "Languages").replace("Developer tools", "Dev tools"), x: a[0], y: a[1], z: a[2] });
    edges.push({ a: "hub", b: g.id });
    const m = g.items.length;
    g.items.forEach((item, j) => {
      const along = j - (m - 1) / 2, out = 0.8 + 0.2 * (j % 2), up = m === 1 ? 0.15 : (j % 2 ? 0.34 : -0.3) + ya * 0.3;
      const s: V = [a[0] + u[0] * out + t[0] * along * 0.62, a[1] + up, a[2] + u[2] * out + t[2] * along * 0.62];
      pos.set(item.name, s);
      nodes.push({ id: item.name, kind: "skill", label: item.name, x: s[0], y: s[1], z: s[2], status: item.status, area: g.id });
      edges.push({ a: g.id, b: item.name });
    });
  });
  const linked = projects.filter((p) => links.byProject.has(p.repo));
  linked.forEach((p, pi) => {
    const names = (links.byProject.get(p.repo) ?? []).filter((n) => pos.has(n));
    let sx = 0, sy = 0, sz = 0;
    for (const n of names) { const q = pos.get(n) as V; sx += q[0]; sy += q[1]; sz += q[2]; }
    const phi = Math.atan2(sz, sx) + ((pi % 3) - 1) * 0.3;
    const y = names.length ? (sy / names.length) * 1.2 + (pi % 2 ? 0.45 : -0.45) : 0;
    nodes.push({ id: p.repo, kind: "project", label: p.title, x: Math.cos(phi) * RP, y, z: Math.sin(phi) * RP });
    for (const n of names) edges.push({ a: n, b: p.repo });
  });
  return { nodes, edges };
}

/** Rotate around Y (yaw) then X (pitch) and project with a simple perspective camera on +z. */
export function projectNode(n: { x: number; y: number; z: number }, yaw: number, pitch: number, cx: number, cy: number, unit: number, cam = 9.5): Projected {
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = n.x * cyw + n.z * syw, z1 = -n.x * syw + n.z * cyw;
  const y2 = n.y * cp - z1 * sp, z2 = n.y * sp + z1 * cp;
  const scale = cam / (cam - z2);
  return { sx: cx + x1 * unit * scale, sy: cy - y2 * unit * scale, scale, depth: z2 };
}

/** Nodes to light up for an active node: its neighbours, plus (for a project) the areas of its skills. */
export function relatedSet(g: Graph3D, id: string): Set<string> {
  const out = new Set<string>([id]);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const nb = (x: string) => g.edges.flatMap((e) => (e.a === x ? [e.b] : e.b === x ? [e.a] : []));
  for (const n of nb(id)) out.add(n);
  const kind = byId.get(id)?.kind;
  if (kind === "project") for (const s of nb(id)) for (const a of nb(s)) if (byId.get(a)?.kind === "area") out.add(a);
  if (kind === "area") for (const s of nb(id)) for (const p of nb(s)) out.add(p);
  if (kind === "hub") return new Set([id]);
  return out;
}
