import { $, h } from "../lib/dom";
import type { Profile } from "../types";

export function renderEducation(p: Profile): void {
  $("#education-root").replaceChildren(
    h("div", { class: "edu-grid" },
      h("ol", { class: "timeline", "aria-label": "Education" }, ...p.education.map((e) =>
        h("li", {},
          h("p", { class: "tl-level" }, e.level, e.period ? ` · ${e.period}` : ""),
          h("h3", {}, e.title),
          h("p", { class: "tl-inst" }, e.institution),
          e.detail ? h("p", { class: "muted" }, e.detail) : null,
          h("p", { class: "metrics" },
            e.cgpa ? h("span", { class: "metric" }, h("b", {}, "CGPA "), e.cgpa) : null,
            e.score ? h("span", { class: "metric" }, h("b", {}, "Score "), e.score) : null)))),
      h("div", {},
        h("h3", { class: "sub" }, "Achievements and milestones"),
        h("ul", { class: "ach" }, ...p.achievements.map((a) =>
          h("li", {}, h("span", { class: "ach-kind" }, a.kind), h("strong", {}, a.title), h("span", { class: "muted" }, a.date), a.detail ? h("span", { class: "muted" }, a.detail) : null))))),
  );
}
