import type { Project, SkillGroup, SkillItem } from "../types";

const STOP = new Set(["and", "the", "of", "in", "with"]);
const tokens = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9+#]+/).filter((t) => t && !STOP.has(t));

/** True when a project's skill label refers to the same thing as a profile skill (token match, so "Git" ≠ "GitHub"). */
export function skillMatches(item: SkillItem | string, projectSkill: string): boolean {
  const a = tokens(typeof item === "string" ? item : item.name);
  const b = tokens(projectSkill);
  return a.some((t) => b.includes(t));
}

export interface SkillLinks { bySkill: Map<string, Project[]>; byProject: Map<string, string[]> }

/** Links each profile skill to the projects where the author said they practised it. */
export function linkSkills(groups: SkillGroup[], projects: Project[]): SkillLinks {
  const bySkill = new Map<string, Project[]>();
  const byProject = new Map<string, string[]>();
  for (const g of groups) for (const item of g.items) {
    for (const p of projects) {
      if ((p.skills ?? []).some((ps) => skillMatches(item, ps))) {
        bySkill.set(item.name, [...(bySkill.get(item.name) ?? []), p]);
        byProject.set(p.repo, [...(byProject.get(p.repo) ?? []), item.name]);
      }
    }
  }
  return { bySkill, byProject };
}
