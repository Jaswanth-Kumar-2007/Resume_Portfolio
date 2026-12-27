import { $, h } from "../lib/dom";
import type { Profile } from "../types";

/** Recognition cards. The whole section stays hidden (with its links) until there is at least one achievement. */
export function renderAchievements(p: Profile): void {
  const list = p.achievements ?? [];
  if (list.length === 0) {
    document.getElementById("achievements")?.setAttribute("hidden", "");
    document.querySelectorAll('a[href="#achievements"]').forEach((a) => a.remove());
    return;
  }
  $("#achievements-root").replaceChildren(h("ul", { class: "ach-grid" }, ...list.map((a) => {
    const li = h("li", { class: "ach-card" },
      h("div", { class: "ach-top" },
        h("span", { class: "ach-rank" }, a.rank ? a.rank.split(" ")[0] ?? "" : "★"),
        a.medal ? h("span", { class: "ach-medal" }, a.medal) : null),
      h("h3", {}, a.title),
      a.event ? h("p", { class: "ach-event" }, a.event) : null,
      h("p", { class: "ach-desc" }, a.description),
      a.rank ? h("p", { class: "ach-meta" }, a.rank) : null,
      a.link ? h("a", { class: "plink", href: a.link, target: "_blank", rel: "noopener noreferrer" }, "GitHub ↗") : null);
    li.addEventListener("pointermove", (e) => {
      const r = li.getBoundingClientRect();
      li.style.setProperty("--mx", `${e.clientX - r.left}px`); li.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
    return li;
  })));
}
