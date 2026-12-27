import { describe, expect, it } from "vitest";
import { linkSkills, skillMatches } from "../src/lib/skills";
import type { Project, SkillGroup } from "../src/types";

const groups: SkillGroup[] = [
  { id: "l", label: "Languages", items: [{ name: "HTML and CSS", status: "used", evidence: "" }, { name: "Python", status: "used", evidence: "" }] },
  { id: "t", label: "Tools", items: [{ name: "Git and branching", status: "used", evidence: "" }, { name: "GitHub", status: "used", evidence: "" }] },
];
const proj = (repo: string, skills: string[]): Project => ({ repo, title: repo, summary: "s", status: "active", featured: false, skills });

describe("skill linking", () => {
  it("does not confuse Git with GitHub", () => {
    expect(skillMatches("Git and branching", "Git")).toBe(true);
    expect(skillMatches("GitHub", "Git")).toBe(false);
    expect(skillMatches("GitHub", "GitHub")).toBe(true);
  });
  it("matches multi-word skills by token", () => expect(skillMatches("HTML and CSS", "HTML")).toBe(true));
  it("links skills to the projects that list them", () => {
    const l = linkSkills(groups, [proj("o/a", ["HTML", "CSS"]), proj("o/b", ["Python", "Git"])]);
    expect(l.bySkill.get("HTML and CSS")?.map((p) => p.repo)).toEqual(["o/a"]);
    expect(l.bySkill.get("Git and branching")?.map((p) => p.repo)).toEqual(["o/b"]);
    expect(l.bySkill.has("GitHub")).toBe(false);
    expect(l.byProject.get("o/b")).toEqual(["Python", "Git and branching"]);
  });
});
