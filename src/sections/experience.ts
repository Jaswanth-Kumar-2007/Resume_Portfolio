import { $, h } from "../lib/dom";
import type { Experience, Project } from "../types";

/** Groups entries by category, in file order. Project entries link to the project's case study. */
export function renderExperience(items: Experience[], projects: Project[], open: (p: Project) => void): void {
  const root = $("#experience-root");
  if (items.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "Experience will appear here.")); return; }
  const groups = new Map<string, Experience[]>();
  for (const x of items) groups.set(x.category, [...(groups.get(x.category) ?? []), x]);
  root.replaceChildren(h("div", { class: "exp-groups" }, ...[...groups].map(([cat, list]) =>
    h("section", { class: "exp-group", "aria-label": cat },
      h("h3", { class: "sub" }, cat),
      h("ul", { class: "exp-list" }, ...list.map((x) => {
        const proj = x.project ? projects.find((p) => p.repo === x.project) : undefined;
        const btn = proj?.case_study ? h("button", { class: "linkish", type: "button" }, "Read the case study →") : null;
        btn?.addEventListener("click", () => proj && open(proj));
        return h("li", { class: "exp-item" },
          h("p", { class: "tl-level" }, [x.period, x.location].filter(Boolean).join(" · ")),
          h("h4", {}, x.role),
          h("p", { class: "tl-inst" }, x.org),
          x.points?.length ? h("ul", { class: "points" }, ...x.points.map((t) => h("li", {}, t))) : null,
          btn);
      }))))));
}
