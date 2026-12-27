import { $, h } from "../lib/dom";
import type { CaseStudy, Project, ProjectsData } from "../types";

const STATUS_LABEL: Record<string, string> = { active: "Active development", ongoing: "Ongoing", completed: "Completed", "in-progress": "In progress", archived: "Archived", experimental: "Experimental" };
const fmt = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" });

/* ---------- case study dialog ---------- */
let dialog: HTMLDialogElement | null = null;
let lastFocus: HTMLElement | null = null;

function block(title: string, body: Node | null): HTMLElement | null {
  return body ? h("section", { class: "cs-block" }, h("h3", {}, title), body) : null;
}
const para = (t?: string) => (t ? h("p", {}, t) : null);
const list = (items?: string[]) => (items?.length ? h("ul", {}, ...items.map((t) => h("li", {}, t))) : null);

export function caseStudyBody(cs: CaseStudy): HTMLElement[] {
  return [
    block("Why it was created", para(cs.why)),
    block("The problem", para(cs.problem)),
    block("How it works", para(cs.how_it_works)),
    block("Key features", list(cs.features)),
    block("Architectural decisions", list(cs.decisions)),
    block("My contribution", para(cs.contribution)),
    block("Challenges and solutions", list(cs.challenges)),
    block("Current limitations", list(cs.limitations)),
    block("Next steps", list(cs.future)),
  ].filter((x): x is HTMLElement => x !== null);
}

export function openCaseStudy(p: Project): void {
  if (!p.case_study) return;
  if (!dialog) {
    dialog = h("dialog", { class: "cs-dialog", "aria-labelledby": "cs-title" });
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog?.close(); });   // click on backdrop
    dialog.addEventListener("close", () => { document.body.classList.remove("modal-open"); lastFocus?.focus(); });
    document.body.append(dialog);
  }
  const close = h("button", { class: "btn btn-sm cs-close", type: "button", "aria-label": "Close case study" }, "Close ✕");
  close.addEventListener("click", () => dialog?.close());
  const links = h("div", { class: "card-links" },
    p.links?.live ? h("a", { class: "btn btn-sm btn-primary", href: p.links.live, target: "_blank", rel: "noopener noreferrer" }, "Live demo ↗") : null,
    p.links?.github ? h("a", { class: "btn btn-sm", href: p.links.github, target: "_blank", rel: "noopener noreferrer" }, "GitHub ↗") : null,
    p.links?.docs ? h("a", { class: "btn btn-sm", href: p.links.docs, target: "_blank", rel: "noopener noreferrer" }, "Docs ↗") : null);
  const facts = [
    ["Status", (STATUS_LABEL[p.status] ?? p.status)],
    p.updated ? ["Last push", fmt(p.updated)] : null,
  ].filter((x): x is string[] => x !== null);
  dialog.replaceChildren(h("div", { class: "cs-inner" },
    h("div", { class: "cs-head" }, h("p", { class: "kicker" }, "Case study"), close),
    h("h2", { id: "cs-title" }, p.title),
    h("p", { class: "cs-sum" }, p.summary),
    h("dl", { class: "cs-facts" }, ...facts.flatMap(([k, v]) => [h("dt", {}, k as string), h("dd", {}, v as string)])),
    links,
    ...caseStudyBody(p.case_study),
  ));
  lastFocus = document.activeElement as HTMLElement | null;
  document.body.classList.add("modal-open");
  dialog.showModal();
  dialog.scrollTop = 0;
}

/* ---------- cards ---------- */
const ARROW = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const icon = (svg: string): HTMLElement => { const s = h("span", { class: "ico", "aria-hidden": "true" }); s.innerHTML = svg; return s; };   // static markup, no user data

const chipsOf = (p: Project): string[] => [...(p.tags ?? []), ...(p.skills ?? [])].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
const monogram = (t: string) => t.split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

function actions(p: Project, extra?: HTMLElement | null): HTMLElement {
  const ext = (href: string, label: string) => { const a = h("a", { class: "plink", href, target: "_blank", rel: "noopener noreferrer" }, label); a.append(icon(ARROW)); return a; };
  return h("div", { class: "pcard-actions" }, extra ?? null,
    p.links?.live ? ext(p.links.live, "Live") : null,
    p.links?.github ? ext(p.links.github, "GitHub") : null,
    p.links?.docs ? ext(p.links.docs, "Docs") : null);
}
function caseBtn(p: Project): HTMLElement | null {
  if (!p.case_study) return null;
  const b = h("button", { class: "btn btn-sm btn-primary", type: "button" }, "Case study");
  b.addEventListener("click", () => openCaseStudy(p));
  return b;
}
/** Generative cover: no screenshots exist for these repositories, so each gets a gradient and its monogram. */
function art(i: number, p: Project): HTMLElement {
  return h("div", { class: "part", style: `--h:${(188 + i * 47) % 360}`, "aria-hidden": "true" }, h("span", { class: "pmono" }, monogram(p.title)));
}

function card(p: Project, i: number): HTMLElement {
  const li = h("li", { class: "pcard", style: `--i:${i}` });
  li.append(
    art(i, p),
    h("div", { class: "pcard-top" },
      h("ul", { class: "pchips" }, ...chipsOf(p).map((c) => h("li", {}, c))),
      h("span", { class: `status status-${p.status}` }, STATUS_LABEL[p.status] ?? p.status)),
    h("h3", {}, p.title),
    h("p", { class: "card-sum" }, p.summary),
    ...(p.updated ? [h("p", { class: "pcard-meta" }, h("span", {}, `Last push ${fmt(p.updated)}`), p.stars ? h("span", {}, `★ ${p.stars}`) : null)] : []),
    actions(p, caseBtn(p)),
  );
  li.addEventListener("pointermove", (e) => {
    const r = li.getBoundingClientRect();
    li.style.setProperty("--mx", `${e.clientX - r.left}px`); li.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
  return li;
}

/** Desktop showcase: a numbered list on the left, one large card on the right with the neighbouring cards peeking behind it. */
function showcase(list: Project[]): HTMLElement {
  let cur = 0;
  const n = list.length;
  const items = list.map((p, i) => {
    const b = h("button", { class: "pl-item", type: "button", "aria-controls": "pstage" }, h("span", { class: "pl-n" }, String(i + 1).padStart(2, "0")), h("span", { class: "pl-t" }, p.title));
    b.addEventListener("click", () => go(i)); b.addEventListener("pointerenter", () => { if (matchMedia("(hover: hover)").matches) go(i); });
    return b;
  });
  const dots = list.map((p, i) => { const d = h("button", { class: "pdot", type: "button", "aria-label": `Show ${p.title}` }); d.addEventListener("click", () => go(i)); return d; });
  const slides = list.map((p, i) => {
    const s = h("article", { class: "pslide", "data-i": String(i) },
      art(i, p),
      h("div", { class: "pslide-top" }, h("ul", { class: "pchips" }, ...chipsOf(p).map((c) => h("li", {}, c))), h("span", { class: `status status-${p.status}` }, STATUS_LABEL[p.status] ?? p.status)),
      h("div", { class: "pslide-bot" }, h("h3", {}, p.title), h("p", { class: "card-sum" }, p.summary), actions(p, caseBtn(p))));
    s.addEventListener("click", (e) => { if (s.dataset.pos !== "0" && !(e.target as HTMLElement).closest("a,button")) go(i); });
    return s;
  });
  const stage = h("div", { class: "pstage", id: "pstage", tabindex: 0, "aria-roledescription": "carousel", "aria-label": "Projects. Use the up and down arrow keys to change project." }, ...slides);
  function go(i: number): void {
    cur = (i + n) % n;
    slides.forEach((s, k) => {
      let d = k - cur; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
      s.dataset.pos = String(clamp(d, -2, 2));
      s.setAttribute("aria-hidden", String(d !== 0)); s.toggleAttribute("inert", d !== 0);
    });
    items.forEach((b, k) => b.setAttribute("aria-current", String(k === cur)));
    dots.forEach((b, k) => b.setAttribute("aria-current", String(k === cur)));
  }
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); go(cur + 1); }
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); }
  });
  go(0);
  return h("div", { class: "pshow" }, h("div", { class: "pl" }, ...items), stage, h("div", { class: "pdots", role: "group", "aria-label": "Project index" }, ...dots));
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function renderProjects(data: ProjectsData): void {
  const root = $("#projects-root");
  const shown = data.projects.filter((x) => !x.hidden);
  if (shown.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "No projects are published yet.")); return; }
  root.replaceChildren(
    showcase(shown),
    h("ul", { class: "pgrid" }, ...shown.map(card)),
    ...(data.generatedAt ? [h("p", { class: "muted fine" }, `Live repository status refreshed ${new Date(data.generatedAt).toLocaleDateString("en", { dateStyle: "medium" })} by the Update Portfolio workflow (last push, stars and archived state).`)] : []),
  );
}
