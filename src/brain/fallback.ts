/** Lightweight static SVG brain-network used when WebGL is unavailable or the 3D scene fails. No three.js import. */
export function drawFallback(svg: SVGElement): void {
  const NS = "http://www.w3.org/2000/svg";
  let s = 42;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pts: [number, number][] = [];
  while (pts.length < 90) {
    const x = rnd() * 2 - 1, y = rnd() * 2 - 1;
    const lobe = x * x * 0.9 + (y * 1.15) ** 2;
    if (lobe < 0.85 && Math.abs(x) > 0.04) pts.push([100 + x * 80, 70 + y * 52]);
  }
  const g = document.createElementNS(NS, "g");
  pts.forEach(([x1, y1], i) => pts.slice(i + 1).forEach(([x2, y2]) => {
    if ((x1 - x2) ** 2 + (y1 - y2) ** 2 < 420) {
      const l = document.createElementNS(NS, "line");
      for (const [k, v] of [["x1", x1], ["y1", y1], ["x2", x2], ["y2", y2]] as const) l.setAttribute(k, v.toFixed(1));
      l.setAttribute("class", "fb-line"); g.append(l);
    }
  }));
  pts.forEach(([x, y], i) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x.toFixed(1)); c.setAttribute("cy", y.toFixed(1)); c.setAttribute("r", i % 11 === 0 ? "2.2" : "1.2");
    c.setAttribute("class", i % 11 === 0 ? "fb-dot fb-accent" : "fb-dot"); g.append(c);
  });
  svg.replaceChildren(g);
}
