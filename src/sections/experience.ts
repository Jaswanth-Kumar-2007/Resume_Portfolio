import { $, h } from "../lib/dom";
import { timeline } from "../lib/timeline";
import type { Experience, Project } from "../types";

/** One timeline, newest first as written. Project entries link to the project's case study. */
export function renderExperience(items: Experience[], projects: Project[], open: (p: Project) => void): void {
  const root = $("#experience-root");
  if (items.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "Experience will appear here.")); return; }
  root.replaceChildren(timeline(items.map((x) => {
    const proj = x.project ? projects.find((p) => p.repo === x.project) : undefined;
    const btn = proj?.case_study ? h("button", { class: "linkish", type: "button" }, "Read the case study →") : null;
    btn?.addEventListener("click", () => proj && open(proj));
    return { ...(x.period ? { badge: x.period } : {}), title: x.role, org: x.org, ...(x.location ? { sub: x.location } : {}), ...(x.points?.length ? { points: x.points } : {}), action: btn };
  }), "Experience"));
}
