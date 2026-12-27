import { Disposer, h, prefersReducedMotion } from "../lib/dom";
import { backward, createNet, forward, loss, step, type Net } from "./mlp";

export type Mode = "input" | "hidden" | "output" | "forward" | "backprop";

export const MODES: { id: Mode; label: string; text: string }[] = [
  { id: "input", label: "Input layer", text: "The input layer holds the raw features. It does no computation: each node simply passes its value on. Here there are three numbers." },
  { id: "hidden", label: "Hidden layers", text: "Hidden layers compute h = tanh(W·x + b). Each node weighs all inputs from the previous layer, adds a bias and applies a non-linearity. Line width shows weight size; blue is positive, silver is negative." },
  { id: "output", label: "Output layer", text: "The output layer turns the last hidden values into predictions. A sigmoid squashes each output to between 0 and 1, which can be read as a probability for that class." },
  { id: "forward", label: "Forward propagation", text: "Values flow left to right. Each layer is computed from the one before it, ending in a prediction. Node brightness shows the activation." },
  { id: "backprop", label: "Backpropagation", text: "The error is sent right to left using the chain rule. Each connection receives a gradient: how much the loss would change if that weight changed. Line width shows gradient size. “Train step” then moves every weight a little against its gradient." },
];

const SIZES = [3, 5, 4, 2];
const X = [0.9, -0.4, 0.6];
const T = [1, 0];
const INPUT_LABELS = ["x₁", "x₂", "x₃"];
const OUT_LABELS = ["class A", "class B"];

const cssVar = (n: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fallback;

export interface NeuralLab { destroy(): void }

export function mountNeuralLab(root: HTMLElement): NeuralLab {
  const d = new Disposer();
  let net: Net = createNet(SIZES);
  let mode: Mode = "forward";
  let progress = 1;             // 0..1 sweep through the layers
  let raf = 0;
  const reduced = prefersReducedMotion();

  const canvas = h("canvas", { class: "nn-canvas", role: "img", "aria-label": "Neural network diagram" });
  const caption = h("p", { class: "nn-caption", "aria-live": "polite" });
  const readout = h("dl", { class: "nn-readout" });
  const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Network view" });
  const play = h("button", { class: "btn btn-sm", type: "button" }, "Replay");
  const train = h("button", { class: "btn btn-sm", type: "button" }, "Train step");
  const reset = h("button", { class: "btn btn-sm btn-ghost", type: "button" }, "Reset weights");
  const note = h("p", { class: "nn-note" },
    h("strong", {}, "Not every model is layered. "),
    "Random forests (trees) and support vector machines (margins and kernels) have no neurons, layers or backpropagation. This diagram only describes neural networks.");

  const tabButtons = MODES.map((m, idx) => {
    const b = h("button", { class: "tab", role: "tab", type: "button", id: `nn-tab-${m.id}`, "aria-selected": "false", tabindex: "-1" }, m.label);
    b.addEventListener("click", () => setMode(m.id));
    b.addEventListener("keydown", (e) => {
      const i = idx;
      const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? MODES.length - 1 : -1;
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
      h("div", { class: "nn-stage" }, canvas),
      h("div", { class: "nn-side" }, caption, readout, h("div", { class: "nn-actions" }, play, train, reset)),
    ),
    note,
  );

  /* ----- drawing ----- */
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const nodePos = (l: number, i: number) => {
    const n = SIZES[l] as number;
    const padL = 38, padR = 74;
    const x = padL + ((W - padL - padR) * l) / (SIZES.length - 1);
    const gap = Math.min(H * 0.17, 54);
    return { x, y: H / 2 + (i - (n - 1) / 2) * gap - 8 };
  };
  // which layers are "lit" for a given mode and sweep progress
  const lit = (l: number): number => {
    const L = SIZES.length - 1;
    switch (mode) {
      case "input": return l === 0 ? 1 : 0.18;
      case "hidden": return l === 1 || l === 2 ? 1 : 0.18;
      case "output": return l === L ? 1 : 0.18;
      case "forward": { const s = progress * (L + 0.6); return Math.max(0.18, Math.min(1, s - l + 0.6)); }
      case "backprop": { const s = progress * (L + 0.6); return Math.max(0.18, Math.min(1, s - (L - l) + 0.6)); }
    }
  };

  function render() {
    if (!ctx || W === 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pass = forward(net, X);
    const grads = backward(net, pass, T);
    const ink = cssVar("--ink", "#F4F4F2"), silver = cssVar("--silver", "#A1A1AA"), blue = cssVar("--blue", "#3B82F6"), muted = cssVar("--muted", "#8B8B95");
    const L = SIZES.length - 1;

    // edges
    let maxG = 1e-9;
    grads.dW.forEach((m) => m.forEach((r) => r.forEach((v) => { maxG = Math.max(maxG, Math.abs(v)); })));
    for (let l = 0; l < L; l++) {
      const alpha = Math.min(lit(l), lit(l + 1)) ;
      for (let j = 0; j < (SIZES[l + 1] as number); j++) for (let i = 0; i < (SIZES[l] as number); i++) {
        const a = nodePos(l, i), b = nodePos(l + 1, j);
        const w = net.W[l]![j]![i] as number, g = grads.dW[l]![j]![i] as number;
        const mag = mode === "backprop" ? Math.abs(g) / maxG : Math.min(1, Math.abs(w) / 1.6);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = mode === "backprop" ? (g >= 0 ? blue : silver) : (w >= 0 ? blue : silver);
        ctx.globalAlpha = (0.08 + 0.7 * mag) * alpha;
        ctx.lineWidth = 0.5 + 2.6 * mag;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // travelling pulse on the leading edge of the sweep
    if ((mode === "forward" || mode === "backprop") && progress < 1) {
      const s = progress * L;
      const l = Math.min(L - 1, Math.floor(s)), f = s - l;
      for (let j = 0; j < (SIZES[l + 1] as number); j++) for (let i = 0; i < (SIZES[l] as number); i++) {
        const [from, to] = mode === "forward" ? [nodePos(l, i), nodePos(l + 1, j)] : [nodePos(L - l, j), nodePos(L - l - 1, i)];
        const t = f;
        ctx.beginPath(); ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, 2.2, 0, 7);
        ctx.fillStyle = ink; ctx.globalAlpha = 0.85; ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // nodes
    ctx.font = "12px 'JetBrains Mono Variable', ui-monospace, monospace";
    ctx.textAlign = "center";
    for (let l = 0; l <= L; l++) {
      const a = lit(l);
      for (let i = 0; i < (SIZES[l] as number); i++) {
        const { x, y } = nodePos(l, i);
        const act = Math.abs((pass.a[l]![i] as number));
        const delta = Math.abs((grads.delta[l]![i] as number));
        const dmax = Math.max(1e-9, ...grads.delta.flat().map(Math.abs));
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, 7);
        ctx.fillStyle = cssVar("--surface", "#111317"); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, 7.5 * (mode === "backprop" ? 0.35 + 0.65 * (delta / dmax) : 0.35 + 0.65 * Math.min(1, act)), 0, 7);
        ctx.fillStyle = mode === "backprop" ? blue : ink; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = a > 0.9 ? blue : silver;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
        ctx.fillStyle = muted;
        if (l === 0) ctx.fillText(INPUT_LABELS[i] as string, x - 26, y + 4);
        if (l === L) ctx.fillText(OUT_LABELS[i] as string, x + 38, y + 4);
      }
      ctx.globalAlpha = 1;
      const names = ["Input", "Hidden 1", "Hidden 2", "Output"];
      ctx.fillStyle = a > 0.9 ? ink : muted;
      ctx.fillText(names[l] as string, nodePos(l, 0).x, H - 14);
    }
    ctx.globalAlpha = 1;
    updateReadout(pass.a[L] as number[]);
  }

  function updateReadout(y: number[]) {
    const f = (v: number) => v.toFixed(3);
    readout.replaceChildren(
      ...([
        ["Input", `[${X.join(", ")}]`],
        ["Output", `[${y.map(f).join(", ")}]`],
        ["Target", `[${T.join(", ")}]`],
        ["Loss", f(loss(y, T))],
      ] as const).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]),
    );
  }

  function layout() {
    const r = canvas.parentElement!.getBoundingClientRect();
    W = Math.max(260, r.width); H = Math.max(260, Math.min(420, W * 0.62));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = `${H}px`;
    render();
  }

  /* ----- animation: only runs while a sweep is playing ----- */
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

  function setMode(m: Mode) {
    mode = m;
    MODES.forEach((x, i) => {
      const on = x.id === m;
      tabButtons[i]!.setAttribute("aria-selected", String(on));
      tabButtons[i]!.tabIndex = on ? 0 : -1;
    });
    caption.textContent = MODES.find((x) => x.id === m)!.text;
    train.disabled = m !== "backprop";
    train.title = m === "backprop" ? "Apply one gradient-descent update" : "Switch to Backpropagation to train";
    sweep();
  }

  play.addEventListener("click", sweep);
  train.addEventListener("click", () => { step(net, backward(net, forward(net, X), T), 0.9); progress = 1; render(); });
  reset.addEventListener("click", () => { net = createNet(SIZES); sweep(); });

  const ro = new ResizeObserver(layout);
  ro.observe(canvas.parentElement!);
  d.add(() => ro.disconnect());
  // pause drawing entirely when scrolled away
  const io = new IntersectionObserver(([e]) => { if (!e?.isIntersecting) cancelAnimationFrame(raf); else if (progress < 1) sweep(); });
  io.observe(root);
  d.add(() => io.disconnect());

  setMode("forward");
  layout();
  return { destroy() { cancelAnimationFrame(raf); d.dispose(); root.replaceChildren(); } };
}
