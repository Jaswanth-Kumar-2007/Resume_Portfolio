/**
 * The page scrollbar. At rest it is a slim light thumb on the right edge that follows the scroll position. While you
 * scroll, hover it or drag it, it opens into a dark pill of section icons (the current section lit) and keeps riding along
 * the edge with the page. Drag it to scroll, tap an icon to jump to that section. Native scrolling is untouched.
 * On phones the same pill is a fixed bar at the bottom of the screen.
 */
import { sectionTop } from "./stack";

export interface RailHandle { onChange(fn: (id: string) => void): void }

export function mountRail(rail: HTMLElement, items: HTMLElement[]): RailHandle {
  const doc = document.documentElement;
  const ids = items.map((i) => i.dataset.sec as string).filter((id) => document.getElementById(id));
  items.forEach((i) => { if (!ids.includes(i.dataset.sec as string)) i.remove(); });
  let listener: (id: string) => void = () => {};
  let cur = -1;
  let anchors: number[] = [];
  const MARGIN = 14;
  const vertical = () => getComputedStyle(rail).flexDirection === "column";

  const measure = () => {
    anchors = ids.map((id) => (id === "home" ? 0 : sectionTop(document.getElementById(id) as HTMLElement) - innerHeight * 0.5));
  };
  const place = () => {
    const max = Math.max(1, doc.scrollHeight - innerHeight);
    const room = Math.max(0, innerHeight - rail.offsetHeight - MARGIN * 2);
    if (vertical()) rail.style.transform = `translateY(${MARGIN + Math.min(1, Math.max(0, scrollY / max)) * room}px)`;
    else rail.style.transform = "";
    let idx = 0;
    anchors.forEach((a, i) => { if (scrollY >= a) idx = i; });
    if (scrollY >= max - 4) idx = ids.length - 1;
    if (idx !== cur) { cur = idx; listener(ids[idx] as string); }
  };
  let raf = 0, timer = 0;
  const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  const awake = () => { rail.classList.add("open"); window.clearTimeout(timer); timer = window.setTimeout(() => { if (!rail.matches(":hover, :focus-within") && !drag) rail.classList.remove("open"); }, 1300); };
  const remeasure = () => { measure(); place(); };
  addEventListener("scroll", () => { queue(); awake(); }, { passive: true });
  addEventListener("resize", remeasure);
  addEventListener("load", remeasure);
  new ResizeObserver(remeasure).observe(document.body);
  rail.addEventListener("pointerenter", () => { rail.classList.add("open"); window.clearTimeout(timer); });
  rail.addEventListener("pointerleave", () => { if (!drag) awake(); });
  rail.addEventListener("focusin", () => rail.classList.add("open"));

  let drag: { y: number; scroll: number; moved: boolean } | null = null;
  rail.addEventListener("pointerdown", (e) => {
    if (!vertical() || e.button !== 0) return;
    drag = { y: e.clientY, scroll: scrollY, moved: false };
  });
  addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientY - drag.y) < 5) return;
    if (!drag.moved) { drag.moved = true; rail.setPointerCapture?.(e.pointerId); rail.classList.add("drag", "open"); }
    const max = Math.max(1, doc.scrollHeight - innerHeight), room = Math.max(1, innerHeight - rail.offsetHeight - MARGIN * 2);
    doc.style.scrollBehavior = "auto"; scrollTo(0, drag.scroll + ((e.clientY - drag.y) / room) * max); doc.style.scrollBehavior = "";
  });
  const end = () => { if (!drag) return; const moved = drag.moved; drag = null; rail.classList.remove("drag"); if (moved) { suppress = true; window.setTimeout(() => (suppress = false), 0); } awake(); };
  let suppress = false;
  addEventListener("pointerup", end); addEventListener("pointercancel", end);
  rail.addEventListener("click", (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); } }, true);   // a drag must not also jump to a section

  measure(); place(); awake();
  return { onChange(fn) { listener = fn; cur = -1; place(); } };
}
