import { Disposer, h, prefersReducedMotion } from "../lib/dom";
import { backward, createNet, explainNeuron, forward, loss, step, type Net } from "./mlp";

export type Mode = "input" | "hidden" | "output" | "forward" | "backprop";

export const MODES: { id: Mode; label: string; text: string; eq: string }[] = [
  { id: "input", label: "Input", eq: "x = [x₁, x₂, x₃]", text: "The input layer holds the raw features. It does no computation: each node passes its value on. Here there are three numbers." },
  { id: "hidden", label: "Hidden", eq: "a = tanh(W·a_prev + b)", text: "A hidden neuron weighs every value from the layer before it, adds a bias and squashes the sum with tanh into the range −1 to 1. Line width is weight size: blue is positive, silver is negative." },
  { id: "output", label: "Output", eq: "y = sigmoid(W·a + b)", text: "The output layer turns the last hidden values into predictions. A sigmoid maps each to between 0 and 1, which can be read as a score for that class." },
  { id: "forward", label: "Forward pass", eq: "x → a₁ → a₂ → y", text: "Values flow left to right. Each layer is computed from the one before, ending in a prediction. Node size shows how strongly each neuron fires." },
  { id: "backprop", label: "Backpropagation", eq: "δ → ∂L/∂w → w − η·∂L/∂w", text: "The error is sent right to left with the chain rule. Every connection gets a gradient: how much the loss would change if that weight changed. Line width is gradient size. “Train step” then nudges every weight against its gradient." },
];

const SIZES = [3, 5, 4, 2];
const X = [0.9, -0.4, 0.6];
const T = [1, 0];
const LR = 0.9;
const INPUT_LABELS = ["x₁", "x₂", "x₃"];
const OUT_LABELS = ["class A", "class B"];
const LAYER_NAMES = ["Input", "Hidden 1", "Hidden 2", "Output"];

const cssVar = (n: string, fb: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
const clone = (n: Net): Net => ({ sizes: n.sizes, W: n.W.map((m) => m.map((r) => [...r])), b: n.b.map((r) => [...r]) });
const lerpNet = (a: Net, b: Net, t: number): Net => ({
  sizes: a.sizes,
  W: a.W.map((m, l) => m.map((r, j) => r.map((v, i) => v + ((b.W[l]![j]![i] as number) - v) * t))),
  b: a.b.map((r, l) => r.map((v, j) => v + ((b.b[l]![j] as number) - v) * t)),
});
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export interface NeuralLab { destroy(): void }

export function mountNeuralLab(root: HTMLElement): NeuralLab {
  const d = new Disposer();
  const reduced = prefersReducedMotion();
  let net: Net = createNet(SIZES);
  let view: Net = net;                       // what is drawn (interpolated while weights animate)
  let mode: Mode = "forward";
  let progress = 1;                          // 0..1 sweep through the layers
  let sel: [number, number] = [1, 0];        // inspected neuron: [layer, index]
  let raf = 0, tweenRaf = 0, autoTimer = 0;
  const history: number[] = [loss(forward(net, X).a[3] as number[], T)];

  /* ---------- DOM ---------- */
  const canvas = h("canvas", { class: "nn-canvas", role: "img", "aria-label": "Neural network diagram. Use the neuron selector to read the numbers for any neuron." });
  const caption = h("p", { class: "nn-caption", "aria-live": "polite" });
  const eq = h("p", { class: "nn-eq" });
  const readout = h("dl", { class: "nn-readout" });
  const calc = h("div", { class: "nn-calc", "aria-live": "polite" });
  const spark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  spark.setAttribute("class", "nn-spark"); spark.setAttribute("viewBox", "0 0 200 48"); spark.setAttribute("role", "img"); spark.setAttribute("aria-label", "Loss over training steps");
  const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Network view" });
  const play = h("button", { class: "btn btn-sm", type: "button" }, "Replay");
  const train = h("button", { class: "btn btn-sm", type: "button" }, "Train step");
  const auto = h("button", { class: "btn btn-sm", type: "button", "aria-pressed": "false" }, "Auto-train");
  const reset = h("button", { class: "btn btn-sm btn-ghost", type: "button" }, "Reset weights");
  const picker = h("select", { id: "nn-pick", "aria-label": "Inspect a neuron" });
  for (let l = 0; l < SIZES.length; l++) for (let j = 0; j < (SIZES[l] as number); j++)
    picker.append(h("option", { value: `${l}:${j}` }, l === 0 ? `Input x${j + 1}` : l === SIZES.length - 1 ? `Output ${["A", "B"][j]}` : `Hidden ${l} · neuron ${j + 1}`));
  picker.value = "1:0";
  const note = h("p", { class: "nn-note" }, h("strong", {}, "Not every model is layered. "),
    "Random forests (trees) and support vector machines (margins and kernels) have no neurons, layers or backpropagation. This diagram describes neural networks only.");

  const tabButtons = MODES.map((m, idx) => {
    const b = h("button", { class: "tab", role: "tab", type: "button", id: `nn-tab-${m.id}`, "aria-selected": "false", tabindex: "-1" }, m.label);
    b.addEventListener("click", () => setMode(m.id));
    b.addEventListener("keydown", (e) => {
      const next = e.key === "ArrowRight" ? idx + 1 : e.key === "ArrowLeft" ? idx - 1 : e.key === "Home" ? 0 : e.key === "End" ? MODES.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      const id = MODES[(next + MODES.length) % MODES.length]!.id;
      setMode(id);
      document.getElementById(`nn-tab-${id}`)?.focus();
    });
    tabs.append(b);
    return b;
  });

  root.replaceChildren(
    tabs,
    h("div", { class: "nn-grid" },
      h("div", { class: "nn-main" }, h("div", { class: "nn-stage" }, canvas), h("div", { class: "nn-actions" }, play, train, auto, reset)),
      h("div", { class: "nn-side" }, caption, eq, readout,
        h("div", { class: "nn-inspect" }, h("label", { for: "nn-pick" }, "Inspect a neuron (or tap one in the diagram)"), picker, calc),
        h("div", { class: "nn-loss" }, h("p", { class: "nn-loss-title" }, "Loss while training"), spark))),
    note,
  );

  /* ---------- drawing ---------- */
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const nodePos = (l: number, i: number) => {
    const n = SIZES[l] as number;
    const padL = 40, padR = 78;
    const x = padL + ((W - padL - padR) * l) / (SIZES.length - 1);
    const gap = Math.min(H * 0.17, 56);
    return { x, y: H / 2 + (i - (n - 1) / 2) * gap - 8 };
  };
  const lit = (l: number): number => {
    const L = SIZES.length - 1;
    switch (mode) {
      case "input": return l === 0 ? 1 : 0.2;
      case "hidden": return l === 1 || l === 2 ? 1 : 0.2;
      case "output": return l === L ? 1 : 0.2;
      case "forward": { const s = progress * (L + 0.6); return Math.max(0.2, Math.min(1, s - l + 0.6)); }
      case "backprop": { const s = progress * (L + 0.6); return Math.max(0.2, Math.min(1, s - (L - l) + 0.6)); }
    }
  };

  function render() {
    if (!ctx || W === 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pass = forward(view, X);
    const grads = backward(view, pass, T);
    const ink = cssVar("--ink", "#F4F4F2"), silver = cssVar("--silver", "#A1A1AA"), blue = cssVar("--blue", "#3B82F6"), muted = cssVar("--muted", "#8B8B95"), surf = cssVar("--surface", "#111317");
    const L = SIZES.length - 1;
    let maxG = 1e-9;
    grads.dW.forEach((m) => m.forEach((r) => r.forEach((v) => { maxG = Math.max(maxG, Math.abs(v)); })));
    const dmax = Math.max(1e-9, ...grads.delta.flat().map(Math.abs));

    for (let l = 0; l < L; l++) {
      const alpha = Math.min(lit(l), lit(l + 1));
      for (let j = 0; j < (SIZES[l + 1] as number); j++) for (let i = 0; i < (SIZES[l] as number); i++) {
        const a = nodePos(l, i), b = nodePos(l + 1, j);
        const w = view.W[l]![j]![i] as number, g = grads.dW[l]![j]![i] as number;
        const mag = mode === "backprop" ? Math.abs(g) / maxG : Math.min(1, Math.abs(w) / 1.6);
        const picked = sel[0] === l + 1 && sel[1] === j;                      // edges into the inspected neuron stand out
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = (mode === "backprop" ? g : w) >= 0 ? blue : silver;
        ctx.globalAlpha = Math.min(1, (0.07 + 0.7 * mag) * alpha * (picked ? 1.6 : 1));
        ctx.lineWidth = 0.5 + 2.8 * mag + (picked ? 0.8 : 0);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if ((mode === "forward" || mode === "backprop") && progress < 1) {          // pulses on the leading edge of the sweep
      const s = progress * L, l = Math.min(L - 1, Math.floor(s)), f = s - l;
      for (let j = 0; j < (SIZES[l + 1] as number); j++) for (let i = 0; i < (SIZES[l] as number); i++) {
        const [from, to] = mode === "forward" ? [nodePos(l, i), nodePos(l + 1, j)] : [nodePos(L - l, j), nodePos(L - l - 1, i)];
        ctx.beginPath(); ctx.arc(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, 2.2, 0, 7);
        ctx.fillStyle = ink; ctx.globalAlpha = 0.85; ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.font = "12px 'JetBrains Mono Variable', ui-monospace, monospace";
    ctx.textAlign = "center";
    for (let l = 0; l <= L; l++) {
      const a = lit(l);
      for (let i = 0; i < (SIZES[l] as number); i++) {
        const { x, y } = nodePos(l, i);
        const act = Math.abs(pass.a[l]![i] as number), delta = Math.abs(grads.delta[l]![i] as number);
        const picked = sel[0] === l && sel[1] === i;
        ctx.globalAlpha = Math.max(a, picked ? 0.9 : 0);
        ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fillStyle = surf; ctx.fill();
        const r = 8 * (mode === "backprop" ? 0.3 + 0.7 * (delta / dmax) : 0.3 + 0.7 * Math.min(1, act));
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = mode === "backprop" ? blue : ink; ctx.fill();
        ctx.lineWidth = picked ? 2.4 : 1.4; ctx.strokeStyle = picked || a > 0.9 ? blue : silver;
        ctx.beginPath(); ctx.arc(x, y, picked ? 14 : 12, 0, 7); ctx.stroke();
        ctx.fillStyle = muted;
        if (l === 0) ctx.fillText(INPUT_LABELS[i] as string, x - 28, y + 4);
        if (l === L) ctx.fillText(OUT_LABELS[i] as string, x + 42, y + 4);
        if (l > 0 && l < L && W > 420) { ctx.fillStyle = silver; ctx.globalAlpha *= 0.85; ctx.fillText((pass.a[l]![i] as number).toFixed(2), x, y - 19); }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = a > 0.9 ? ink : muted;
      ctx.fillText(LAYER_NAMES[l] as string, nodePos(l, 0).x, H - 12);
    }
    ctx.globalAlpha = 1;
    updatePanels(pass.a[L] as number[], pass, grads);
  }

  function updatePanels(y: number[], pass: ReturnType<typeof forward>, grads: ReturnType<typeof backward>) {
    const f = (v: number) => v.toFixed(3);
    readout.replaceChildren(...([
      ["Input", `[${X.join(", ")}]`], ["Output", `[${y.map(f).join(", ")}]`], ["Target", `[${T.join(", ")}]`], ["Loss", f(loss(y, T))],
    ] as const).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
    const ex = explainNeuron(view, pass, grads, T, sel[0], sel[1], mode === "backprop" ? "backward" : "forward");
    calc.replaceChildren(
      h("p", { class: "calc-title" }, ex.title, h("span", { class: "calc-mode" }, mode === "backprop" ? " · backward" : " · forward")),
      h("p", { class: "calc-formula" }, ex.formula),
      h("dl", { class: "calc-rows" }, ...ex.rows.flatMap((r) => [h("dt", {}, r.k), h("dd", {}, r.v)])));
    const max = Math.max(...history, 1e-6), n = history.length;
    const pts = history.map((v, i) => `${(n === 1 ? 2 : (i / (n - 1)) * 196 + 2).toFixed(1)},${(44 - (v / max) * 40).toFixed(1)}`).join(" ");
    spark.innerHTML = `<polyline fill="none" stroke="currentColor" stroke-width="1.6" points="${pts}"/><circle cx="${n === 1 ? 2 : 198}" cy="${(44 - ((history[n - 1] as number) / max) * 40).toFixed(1)}" r="2.6" fill="currentColor"/>`;
  }

  function layout() {
    const r = canvas.parentElement!.getBoundingClientRect();
    W = Math.max(260, r.width - 16); H = Math.max(270, Math.min(430, W * 0.64));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = `${H}px`;
    render();
  }

  /* ---------- animation: runs only while something is moving ---------- */
  function sweep() {
    cancelAnimationFrame(raf);
    if (reduced || (mode !== "forward" && mode !== "backprop")) { progress = 1; render(); return; }
    progress = 0;
    const start = performance.now(), dur = 2600;
    const tick = (now: number) => {
      progress = Math.min(1, (now - start) / dur);
      render();
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function trainOnce(animate = true) {
    const before = clone(net);
    step(net, backward(net, forward(net, X), T), LR);
    history.push(loss(forward(net, X).a[3] as number[], T));
    if (history.length > 120) history.shift();
    cancelAnimationFrame(tweenRaf);
    if (!animate || reduced) { view = net; progress = 1; render(); return; }
    const start = performance.now(), dur = 420;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      view = lerpNet(before, net, ease(t));
      render();
      if (t < 1) tweenRaf = requestAnimationFrame(tick); else view = net;
    };
    tweenRaf = requestAnimationFrame(tick);
  }

  function stopAuto() {
    clearInterval(autoTimer); autoTimer = 0;
    auto.textContent = "Auto-train"; auto.setAttribute("aria-pressed", "false");
  }
  function startAuto() {
    auto.textContent = "Stop"; auto.setAttribute("aria-pressed", "true");
    let n = 0;
    autoTimer = window.setInterval(() => { trainOnce(false); if (++n >= 160) stopAuto(); }, 60);
  }

  function setMode(m: Mode) {
    mode = m;
    MODES.forEach((x, i) => { const on = x.id === m; tabButtons[i]!.setAttribute("aria-selected", String(on)); tabButtons[i]!.tabIndex = on ? 0 : -1; });
    const md = MODES.find((x) => x.id === m)!;
    caption.textContent = md.text; eq.textContent = md.eq;
    sweep();
  }

  play.addEventListener("click", sweep);
  train.addEventListener("click", () => { if (mode !== "backprop") setMode("backprop"); trainOnce(true); });
  auto.addEventListener("click", () => { if (autoTimer) stopAuto(); else { if (mode !== "backprop") setMode("backprop"); startAuto(); } });
  reset.addEventListener("click", () => { stopAuto(); net = createNet(SIZES); view = net; history.length = 0; history.push(loss(forward(net, X).a[3] as number[], T)); sweep(); });
  picker.addEventListener("change", () => { const [l, j] = picker.value.split(":").map(Number) as [number, number]; sel = [l, j]; render(); });
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best: [number, number] | null = null, bd = 26 * 26;
    for (let l = 0; l < SIZES.length; l++) for (let i = 0; i < (SIZES[l] as number); i++) {
      const p = nodePos(l, i), dd = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (dd < bd) { bd = dd; best = [l, i]; }
    }
    if (best) { sel = best; picker.value = `${best[0]}:${best[1]}`; render(); }
  });
  canvas.style.cursor = "pointer";

  const ro = new ResizeObserver(layout);
  ro.observe(canvas.parentElement!);
  d.add(() => ro.disconnect());
  const io = new IntersectionObserver(([e]) => { if (!e?.isIntersecting) { cancelAnimationFrame(raf); stopAuto(); } else if (progress < 1) sweep(); });
  io.observe(root);
  d.add(() => io.disconnect());

  setMode("forward");
  layout();
  return { destroy() { cancelAnimationFrame(raf); cancelAnimationFrame(tweenRaf); stopAuto(); d.dispose(); root.replaceChildren(); } };
}
