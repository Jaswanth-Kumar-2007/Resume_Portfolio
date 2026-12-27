import { describe, expect, it } from "vitest";
import { layoutGraph, projectNode, relatedSet } from "../src/lib/graph3d";
import { linkSkills } from "../src/lib/skills";
import type { Project, SkillGroup } from "../src/types";

const groups: SkillGroup[] = [
  { id: "lang", label: "Programming languages", items: [{ name: "Python", status: "used", evidence: "e" }, { name: "C++", status: "used", evidence: "e" }] },
  { id: "ml", label: "Machine learning", items: [{ name: "ML fundamentals", status: "learning", evidence: "e" }] },
  { id: "tools", label: "Developer tools", items: [{ name: "Git", status: "used", evidence: "e" }] },
];
const proj = (repo: string, skills: string[]): Project => ({ repo, title: repo, summary: "s", status: "active", featured: false, skills });
const projects = [proj("o/a", ["Python", "Git"]), proj("o/b", ["Python"]), proj("o/none", [])];

describe("3D skill graph", () => {
  const links = linkSkills(groups, projects);
  const g = layoutGraph(groups, links, projects);
  it("has a hub, every area and skill, and only projects that practised a skill", () => {
    expect(g.nodes.filter((n) => n.kind === "hub")).toHaveLength(1);
    expect(g.nodes.filter((n) => n.kind === "area")).toHaveLength(3);
    expect(g.nodes.filter((n) => n.kind === "skill").map((n) => n.id).sort()).toEqual(["C++", "Git", "ML fundamentals", "Python"]);
    expect(g.nodes.filter((n) => n.kind === "project").map((n) => n.id).sort()).toEqual(["o/a", "o/b"]);
  });
  it("has unique ids, finite coordinates and only valid edges", () => {
    const ids = g.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of g.nodes) for (const v of [n.x, n.y, n.z]) expect(Number.isFinite(v)).toBe(true);
    for (const e of g.edges) { expect(ids).toContain(e.a); expect(ids).toContain(e.b); }
  });
  it("lays areas out in 3D, not on a plane", () => {
    const areas = g.nodes.filter((n) => n.kind === "area");
    expect(new Set(areas.map((a) => Math.round(a.z * 100))).size).toBeGreaterThan(1);
    expect(new Set(areas.map((a) => Math.round(a.y * 100))).size).toBeGreaterThan(1);
  });
  it("projects nearer points larger and rotates around the vertical axis", () => {
    const near = projectNode({ x: 0, y: 0, z: 2 }, 0, 0, 100, 100, 50), far = projectNode({ x: 0, y: 0, z: -2 }, 0, 0, 100, 100, 50);
    expect(near.scale).toBeGreaterThan(far.scale);
    const turned = projectNode({ x: 1, y: 0, z: 0 }, Math.PI, 0, 100, 100, 50);
    expect(turned.sx).toBeLessThan(100);
  });
  it("lights up a project's skills and their areas", () => {
    const r = relatedSet(g, "o/a");
    for (const id of ["o/a", "Python", "Git", "lang", "tools"]) expect(r.has(id)).toBe(true);
    expect(r.has("ml")).toBe(false);
  });
  it("keeps nodes apart so labels stay readable", () => {
    const pts = g.nodes;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i]!, b = pts[j]!;
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(0.25);
    }
  });
});
