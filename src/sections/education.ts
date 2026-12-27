import { $, h } from "../lib/dom";
import type { Profile } from "../types";

/** Education only. Open source and projects live in Experience; nothing is repeated here. */
export function renderEducation(p: Profile): void {
  $("#education-root").replaceChildren(
    h("ol", { class: "timeline timeline-wide", "aria-label": "Education" }, ...p.education.map((e) =>
      h("li", {},
        h("p", { class: "tl-level" }, [e.level, e.period].filter(Boolean).join(" · ")),
        h("h3", {}, e.title),
        h("p", { class: "tl-inst" }, e.institution),
        e.detail ? h("p", { class: "muted" }, e.detail) : null,
        e.cgpa || e.score ? h("p", { class: "metrics" },
          e.cgpa ? h("span", { class: "metric" }, h("b", {}, "CGPA "), e.cgpa) : null,
          e.score ? h("span", { class: "metric" }, h("b", {}, "Score "), e.score) : null) : null))),
  );
}
