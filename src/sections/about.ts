import { $, h } from "../lib/dom";
import type { Profile } from "../types";

export function renderAbout(p: Profile): void {
  $("#about-tagline").textContent = p.about.tagline ?? "";
  $("#about-body").replaceChildren(...p.about.paragraphs.map((t) => h("p", {}, t)));
  $("#about-interests").replaceChildren(...p.about.interests.map((t) => h("li", { class: "chip" }, t)));
  $("#about-goal").textContent = p.about.goals;
  $("#about-facts").replaceChildren(...(p.about.facts ?? []).flatMap((f) => [h("dt", {}, f.label), h("dd", {}, f.value)]));
}
