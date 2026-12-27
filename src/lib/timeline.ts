import { h } from "./dom";

export interface TLItem {
  badge?: string; title: string; org?: string; sub?: string;
  metrics?: [string, string][]; chips?: string[]; points?: string[]; action?: HTMLElement | null;
}

/**
 * A centred vertical timeline whose cards alternate left and right (one column on small screens). The line fills as
 * you scroll, each dot lights when you reach it, and a spotlight follows the cursor across a card.
 */
export function timeline(items: TLItem[], label: string): HTMLElement {
  const lis = items.map((x, i) => {
    const card = h("article", { class: "tl2-card" },
      h("div", { class: "tl2-top" }, h("h3", {}, x.title), x.badge ? h("span", { class: "tl2-badge" }, x.badge) : null),
      x.org ? h("p", { class: "tl2-org" }, x.org) : null,
      x.sub ? h("p", { class: "tl2-sub" }, x.sub) : null,
      x.metrics?.length ? h("p", { class: "tl2-metrics" }, ...x.metrics.map(([k, v]) => h("span", { class: "metric" }, h("b", {}, `${k} `), v))) : null,
      x.chips?.length ? h("ul", { class: "tl2-chips" }, ...x.chips.map((c) => h("li", {}, c))) : null,
      x.points?.length ? h("ul", { class: "points" }, ...x.points.map((t) => h("li", {}, t))) : null,
      x.action ?? null);
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`); card.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
    return h("li", { class: "tl2-item", "data-side": i % 2 ? "r" : "l" }, h("span", { class: "tl2-dot", "aria-hidden": "true" }), card);
  });
  const ol = h("ol", { class: "tl2", "aria-label": label }, ...lis);
  let ticking = false;
  const update = () => {
    ticking = false;
    const r = ol.getBoundingClientRect(), mid = innerHeight * 0.62;
    ol.style.setProperty("--tp", String(Math.min(1, Math.max(0, (mid - r.top) / Math.max(1, r.height)))));
    for (const li of lis) li.classList.toggle("lit", li.getBoundingClientRect().top < mid);
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener("resize", update);
  requestAnimationFrame(update);
  return ol;
}
