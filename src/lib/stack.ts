/**
 * Stacked sections: every section is sticky, so the next one slides up and covers the one before it. A section taller
 * than the screen first scrolls normally and only sticks when its bottom edge reaches the bottom of the screen
 * (a negative `top`), so none of its content is ever hidden.
 */
const view = () => document.getElementById("home-view") as HTMLElement;
const sections = () => [...view().children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.tagName === "SECTION");

export function mountStack(): void {
  const fit = () => { for (const s of sections()) s.style.top = `${Math.min(0, innerHeight - s.offsetHeight)}px`; };
  fit();
  addEventListener("resize", fit);
  const ro = new ResizeObserver(fit);
  sections().forEach((s) => ro.observe(s));
}

/** Where a section (or an element inside one) sits in the page when nothing is stuck: the sum of the heights before it. */
export function sectionTop(el: HTMLElement): number {
  const secs = sections();
  const sec = el.closest<HTMLElement>("#home-view > section");
  if (!sec) return el.getBoundingClientRect().top + scrollY;
  let y = view().getBoundingClientRect().top + scrollY;
  for (const s of secs) { if (s === sec) break; y += s.offsetHeight; }
  if (el !== sec) y += el.getBoundingClientRect().top - sec.getBoundingClientRect().top;
  return y;
}
