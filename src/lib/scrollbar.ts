/**
 * The page scrollbar is the section rail: one icon per section and a glowing thumb that slides between the icons as the
 * page scrolls (the scroll position is mapped piecewise onto the icon positions, so it always rests on the icon of the
 * section you are in). The thumb can be dragged; clicking an icon jumps to its section. Native scrolling is untouched.
 */
export interface RailHandle { onChange(fn: (id: string) => void): void }

export function mountRail(rail: HTMLElement, thumb: HTMLElement, items: HTMLElement[]): RailHandle {
  const doc = document.documentElement;
  const ids = items.map((i) => i.dataset.sec as string).filter((id) => document.getElementById(id));
  const els = items.filter((i) => ids.includes(i.dataset.sec as string));
  items.forEach((i) => { if (!els.includes(i)) i.remove(); });             // sections that are hidden or absent get no icon
  let listener: (id: string) => void = () => {};
  let cur = -1;
  let anchors: number[] = [];                                             // scroll offset at which each icon is "reached"
  let vertical = true;

  const measure = () => {
    vertical = getComputedStyle(rail).flexDirection === "column";
    const max = Math.max(1, doc.scrollHeight - innerHeight);
    let prev = -1;
    anchors = ids.map((id, i) => {
      const el = document.getElementById(id) as HTMLElement;
      const top = id === "home" ? 0 : el.getBoundingClientRect().top + scrollY - innerHeight * 0.3;
      const a = Math.min(max - (ids.length - 1 - i), Math.max(prev + 1, top));   // strictly increasing, last one reachable
      prev = a; return a;
    });
    const first = els[0] as HTMLElement;
    thumb.style.width = `${first.offsetWidth}px`; thumb.style.height = `${first.offsetHeight}px`;
    thumb.style.left = `${first.offsetLeft}px`; thumb.style.top = `${first.offsetTop}px`;   // start exactly on the first icon
  };
  const pos = (i: number) => { const e = els[i] as HTMLElement; return vertical ? e.offsetTop : e.offsetLeft; };
  const fractional = (y: number) => {                                     // scroll offset → icon index (float)
    if (y <= (anchors[0] as number)) return 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i] as number, b = anchors[i + 1] as number;
      if (y < b) return i + (y - a) / (b - a);
    }
    return anchors.length - 1;
  };
  const place = () => {
    if (!anchors.length) return;
    const f = fractional(scrollY), i0 = Math.min(els.length - 1, Math.floor(f)), i1 = Math.min(els.length - 1, i0 + 1), t = f - i0;
    const p = pos(i0) - pos(0) + (pos(i1) - pos(i0)) * t;
    thumb.style.transform = vertical ? `translateY(${p}px)` : `translateX(${p}px)`;
    els.forEach((e, i) => e.style.setProperty("--near", String(Math.max(0, 1 - Math.abs(i - f)).toFixed(2))));
    const near = Math.round(f);
    if (near !== cur) { cur = near; listener(ids[near] as string); }
  };
  let raf = 0;
  const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  const remeasure = () => { measure(); place(); };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", remeasure);
  new ResizeObserver(remeasure).observe(document.body);                   // the page grows as lazy sections load
  addEventListener("load", remeasure);

  let drag: { start: number; f: number } | null = null;
  thumb.addEventListener("pointerdown", (e) => {
    drag = { start: vertical ? e.clientY : e.clientX, f: fractional(scrollY) };
    thumb.setPointerCapture(e.pointerId); thumb.classList.add("drag"); e.preventDefault();
  });
  thumb.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const pitch = Math.max(1, (pos(els.length - 1) - pos(0)) / Math.max(1, els.length - 1));
    const f = Math.min(els.length - 1, Math.max(0, drag.f + ((vertical ? e.clientY : e.clientX) - drag.start) / pitch));
    const i0 = Math.min(els.length - 2, Math.floor(f)), t = f - i0;
    const y = (anchors[i0] as number) + ((anchors[i0 + 1] as number) - (anchors[i0] as number)) * t;
    doc.style.scrollBehavior = "auto"; scrollTo(0, y); doc.style.scrollBehavior = "";
  });
  const end = () => { drag = null; thumb.classList.remove("drag"); };
  thumb.addEventListener("pointerup", end); thumb.addEventListener("pointercancel", end);

  measure(); place();
  return { onChange(fn) { listener = fn; cur = -1; place(); } };
}
