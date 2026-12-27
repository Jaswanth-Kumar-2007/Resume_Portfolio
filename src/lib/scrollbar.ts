/**
 * A custom scrollbar: a rounded thumb that follows the page, can be dragged, and a click on the track pages up or down.
 * The native bar is hidden by CSS but native scrolling (wheel, touch, keyboard) is untouched.
 */
export function mountScrollbar(track: HTMLElement, thumb: HTMLElement): void {
  const doc = document.documentElement;
  const metrics = () => {
    const total = doc.scrollHeight, view = innerHeight, th = track.clientHeight;
    const h = Math.min(th, Math.max(56, (view / total) * th));
    return { total, view, th, h, max: Math.max(1, total - view), room: Math.max(1, th - h) };
  };
  const place = () => {
    const m = metrics();
    track.classList.toggle("off", m.total <= m.view + 2);
    thumb.style.height = `${m.h}px`;
    thumb.style.transform = `translateY(${(scrollY / m.max) * m.room}px)`;
  };
  let raf = 0;
  const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  new ResizeObserver(queue).observe(document.body);              // the page grows as lazy sections load

  let drag: { y: number; top: number } | null = null;
  thumb.addEventListener("pointerdown", (e) => {
    const m = metrics();
    drag = { y: e.clientY, top: (scrollY / m.max) * m.room };
    thumb.setPointerCapture(e.pointerId); thumb.classList.add("drag"); e.preventDefault();
  });
  thumb.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const m = metrics();
    const top = Math.min(m.room, Math.max(0, drag.top + (e.clientY - drag.y)));
    doc.style.scrollBehavior = "auto"; scrollTo(0, (top / m.room) * m.max); doc.style.scrollBehavior = "";
  });
  const end = () => { drag = null; thumb.classList.remove("drag"); };
  thumb.addEventListener("pointerup", end); thumb.addEventListener("pointercancel", end);
  track.addEventListener("pointerdown", (e) => {
    if (e.target === thumb) return;
    const r = thumb.getBoundingClientRect();
    scrollBy({ top: (e.clientY < r.top ? -1 : 1) * innerHeight * 0.85, behavior: "smooth" });
  });
  place();
}
