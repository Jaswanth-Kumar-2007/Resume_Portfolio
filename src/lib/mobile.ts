/**
 * Phones: a header with one icon per section. Choosing a tab swaps the page to that section (no scrolling effects, no
 * stacking); the brain stays as the background of Home. On wider screens none of this is active.
 */
const SECTIONS: [string, string][] = [["home", "Home"], ["about", "About"], ["skills", "Skills"], ["projects", "Projects"], ["experience", "Experience"], ["education", "Education"], ["achievements", "Achievements"], ["writing", "Writing"], ["contact", "Contact"]];

export interface MobileTabs { active: () => boolean; show: (id: string) => void }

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
  const tabs = [...tabsEl.querySelectorAll<HTMLElement>(".mt")];

  const topOf = (id: string): HTMLElement | null => document.getElementById(id)?.closest<HTMLElement>("#home-view > section") ?? null;
  function show(id: string): void {
    const sec = topOf(id) ?? topOf("home");
    if (!sec) return;
    for (const s of secs()) s.classList.toggle("m-on", s === sec);
    for (const t of tabs) { const on = t.dataset.sec === sec.id; t.classList.toggle("on", on); if (on) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current"); }
    scrollTo(0, 0);
    // The swap itself is instant: what is already on screen simply appears. Only what you scroll down to animates in.
    sec.classList.add("m-fresh");
    for (const el of sec.querySelectorAll<HTMLElement>(".rv")) if (el.getBoundingClientRect().top < innerHeight) el.classList.add("in");
    requestAnimationFrame(() => requestAnimationFrame(() => sec.classList.remove("m-fresh")));
    if (id === "github") document.getElementById("github")?.scrollIntoView();
  }
  function apply(): void {
    document.body.classList.toggle("m-tabs", mq.matches);
    if (mq.matches) {
      const want = location.hash.length > 1 && /^#[\w-]+$/.test(location.hash) ? location.hash.slice(1) : "home";
      show(want);
    } else {
      for (const s of secs()) s.classList.remove("m-on", "m-fresh");
    }
  }
  mq.addEventListener("change", apply);
  apply();
  return { active: () => mq.matches, show };
}
