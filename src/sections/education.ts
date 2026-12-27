import { $ } from "../lib/dom";
import { timeline } from "../lib/timeline";
import type { Profile } from "../types";

export function renderEducation(p: Profile): void {
  $("#education-root").replaceChildren(timeline(p.education.map((e) => ({
    ...(e.period ? { badge: e.period } : {}),
    title: e.title, org: e.institution, sub: e.level,
    metrics: [...(e.cgpa ? [["CGPA", e.cgpa] as [string, string]] : []), ...(e.score ? [["Score", e.score] as [string, string]] : [])],
    ...(e.detail ? { points: [e.detail] } : {}),
  })), "Education"));
}
