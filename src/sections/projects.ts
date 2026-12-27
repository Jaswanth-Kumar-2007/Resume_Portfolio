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
const REPO = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/></svg>';
const icon = (svg: string): HTMLElement => { const s = h("span", { class: "ico", "aria-hidden": "true" }); s.innerHTML = svg; return s; };   // static markup, no user data

function card(p: Project, i: number): HTMLElement {
  const li = h("li", { class: "pcard", style: `--i:${i}` });
  const open = p.case_study ? h("button", { class: "btn btn-sm btn-primary", type: "button" }, "Case study") : null;
  open?.addEventListener("click", () => openCaseStudy(p));
  const ext = (href: string, label: string) => { const a = h("a", { class: "plink", href, target: "_blank", rel: "noopener noreferrer" }, label); a.append(icon(ARROW)); return a; };
  li.append(
    h("div", { class: "pcard-top" },
      h("span", { class: "pcard-repo" }, icon(REPO), h("span", {}, String(i + 1).padStart(2, "0"))),
      h("span", { class: `status status-${p.status}` }, STATUS_LABEL[p.status] ?? p.status)),
    h("h3", {}, p.title),
    h("p", { class: "card-sum" }, p.summary),
    h("p", { class: "pcard-meta" },
      p.updated ? h("span", {}, `Last push ${fmt(p.updated)}`) : null,
      p.stars ? h("span", {}, `★ ${p.stars}`) : null,
      p.forks ? h("span", {}, `⑂ ${p.forks}`) : null),
    h("div", { class: "pcard-actions" }, open,
      p.links?.live ? ext(p.links.live, "Live") : null,
      p.links?.github ? ext(p.links.github, "GitHub") : null,
      p.links?.docs ? ext(p.links.docs, "Docs") : null),
  );
  li.addEventListener("pointermove", (e) => {                       // spotlight follows the cursor
    const r = li.getBoundingClientRect();
    li.style.setProperty("--mx", `${e.clientX - r.left}px`); li.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
  return li;
}

export function renderProjects(data: ProjectsData): void {
  const root = $("#projects-root");
  const shown = data.projects.filter((x) => !x.hidden);
  if (shown.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "No projects are published yet.")); return; }
  root.replaceChildren(
    h("ul", { class: "pgrid" }, ...shown.map(card)),
    ...(data.generatedAt ? [h("p", { class: "muted fine" }, `Live repository status refreshed ${new Date(data.generatedAt).toLocaleDateString("en", { dateStyle: "medium" })} by the Update Portfolio workflow (last push, stars and archived state).`)] : []),
  );
}
