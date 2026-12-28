/**
 * Phones: a fixed header with one icon per section. The page is ONE continuous scroll (every section stays on the page,
 * nothing is swapped or hidden). Tapping an icon scrolls to that section; the icon of the section you are reading lights
 * up as you scroll, and a thin progress line under the header fills. On wider screens none of this is active.
 */
const SECTIONS: [string, string][] = [["home", "Home"], ["about", "About"], ["skills", "Skills"], ["projects", "Projects"], ["experience", "Experience"], ["education", "Education"], ["achievements", "Achievements"], ["writing", "Writing"], ["contact", "Contact"]];
const HEADER = 54;

export interface MobileTabs { active: () => boolean; show: (id: string, smooth?: boolean) => void }

export function mountMobileTabs(header: HTMLElement): MobileTabs {
  const mq = matchMedia("(max-width: 960px)");
  const view = document.getElementById("home-view") as HTMLElement;
  const secs = () => [...view.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.tagName === "SECTION" && !c.hidden);
  const tabsEl = header.querySelector<HTMLElement>(".mnav-tabs") as HTMLElement;
  for (const [id, label] of SECTIONS) {
    if (!document.getElementById(id)) continue;
    const a = document.createElement("a");
    a.className = "mt"; a.href = `#${id}`; a.dataset.sec = id; a.setAttribute("aria-label", label); a.title = label;
    const ico = document.querySelector(`.rl[data-sec="${id}"] .rl-ico`);                 // the same icons as the desktop rail
    if (ico) a.append(ico.cloneNode(true));
    else a.textContent = label;
    tabsEl.append(a);
  }
  const bar = document.createElement("i");
  bar.className = "mnav-progress"; bar.setAttribute("aria-hidden", "true");
  header.append(bar);
  const tabs = [...tabsEl.querySelectorAll<HTMLElement>(".mt")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const topOf = (id: string): HTMLElement | null => document.getElementById(id)?.closest<HTMLElement>("#home-view > section") ?? null;
  function mark(id: string): void {
    for (const t of tabs) { const on = t.dataset.sec === id; t.classList.toggle("on", on); if (on) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current"); }
  }
  /** Scrolls to a section (or to an element inside one, such as #github). Home is the very top. */
  function show(id: string, smooth = true): void {
    const el = document.getElementById(id) ?? document.getElementById("home");
    if (!el) return;
    const y = id === "home" ? 0 : Math.max(0, el.getBoundingClientRect().top + scrollY - HEADER - (el.id === "github" ? 8 : 0));
    scrollTo({ top: y, behavior: smooth && !reduced ? "smooth" : "auto" });
  }

  let ticking = false;
  function onScroll(): void {
    if (!mq.matches || ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
      const line = HEADER + innerHeight * 0.3;                                          // the section crossing this line is "current"
      let cur = "home";
      for (const s of secs()) if (s.getBoundingClientRect().top <= line) cur = s.id;
      if (max > 0 && scrollY >= max - 4) cur = secs().at(-1)?.id ?? cur;
      mark(cur);
    });
  }
  function apply(): void {
    document.body.classList.toggle("m-tabs", mq.matches);
    if (mq.matches) {
      if (/^#[\w-]+$/.test(location.hash) && topOf(location.hash.slice(1))) requestAnimationFrame(() => show(location.hash.slice(1), false));
      onScroll();
    }
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll, { passive: true });
  mq.addEventListener("change", apply);
  apply();
  return { active: () => mq.matches, show };
}
