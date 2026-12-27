import { $, h } from "../lib/dom";
import type { Experience } from "../types";

export function renderExperience(items: Experience[]): void {
  const root = $("#experience-root");
  if (items.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "Experience will appear here.")); return; }
  root.replaceChildren(h("ol", { class: "timeline", "aria-label": "Experience" }, ...items.map((x) =>
    h("li", {},
      h("p", { class: "tl-level" }, [x.type, x.period].filter(Boolean).join(" · ")),
      h("h3", {}, x.role),
      h("p", { class: "tl-inst" }, x.org),
      x.location ? h("p", { class: "muted fine" }, x.location) : null,
      x.points?.length ? h("ul", { class: "points" }, ...x.points.map((t) => h("li", {}, t))) : null))));
}
