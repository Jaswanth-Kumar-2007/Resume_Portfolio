import { $, h } from "../lib/dom";
import { filterProjects, sortProjects, uniqueTags, type ProjectSort } from "../lib/filters";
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
function card(p: Project): HTMLElement {
  const li = h("li", { class: "card" + (p.featured ? " card-featured" : "") });
  const open = p.case_study ? h("button", { class: "btn btn-sm", type: "button" }, "Case study") : null;
  open?.addEventListener("click", () => openCaseStudy(p));
  const kids: (HTMLElement | null)[] = [
    h("div", { class: "card-top" },
      h("span", { class: `status status-${p.status}` }, STATUS_LABEL[p.status] ?? p.status),
      p.featured ? h("span", { class: "badge badge-feat" }, "Featured") : null),
    h("h3", {}, p.title),
    h("p", { class: "card-sum" }, p.summary),
    p.skills?.length ? h("div", {}, h("p", { class: "learned" }, "What I practised"), h("ul", { class: "stack" }, ...p.skills.map((s) => h("li", {}, s)))) : null,
    p.updated ? h("p", { class: "muted fine card-meta" }, `Last pushed ${fmt(p.updated)}${p.forks ? ` · ⑂ ${p.forks}` : ""}${p.stars ? ` · ★ ${p.stars}` : ""}`) : null,
    h("div", { class: "card-links" }, open,
      p.links?.live ? h("a", { href: p.links.live, target: "_blank", rel: "noopener noreferrer" }, "Live ↗") : null,
      p.links?.github ? h("a", { href: p.links.github, target: "_blank", rel: "noopener noreferrer" }, "GitHub ↗") : null,
      p.links?.docs ? h("a", { href: p.links.docs, target: "_blank", rel: "noopener noreferrer" }, "Docs ↗") : null),
  ];
  for (const k of kids) if (k) li.append(k);
  return li;
}

export function renderProjects(data: ProjectsData): void {
  const root = $("#projects-root");
  const all = data.projects;
  if (all.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "No projects are published yet.")); return; }

  const search = h("input", { type: "search", id: "p-q", placeholder: "Search projects", "aria-label": "Search projects", autocomplete: "off" });
  const mk = (id: string, label: string, opts: [string, string][]) => h("select", { id, "aria-label": label }, ...opts.map(([v, t]) => h("option", { value: v }, t)));
  const status = mk("p-status", "Filter by status", [["all", "All statuses"], ...[...new Set(all.map((x) => x.status))].map((s): [string, string] => [s, STATUS_LABEL[s] ?? s])]);
  const tag = mk("p-tag", "Filter by tag", [["all", "All tags"], ...uniqueTags(all).map((t): [string, string] => [t, t])]);
  const sort = mk("p-sort", "Sort projects", [["featured", "Featured first"], ["recent", "Recently updated"], ["stars", "Most stars"], ["title", "Title A–Z"]]);
  const grid = h("ul", { class: "cards" });
  const count = h("p", { class: "muted", "aria-live": "polite" });
  const empty = h("p", { class: "empty", hidden: true }, "No projects match these filters.");
  const reset = h("button", { class: "btn btn-sm btn-ghost", type: "button" }, "Clear");

  const apply = () => {
    const rows = sortProjects(filterProjects(all, { query: search.value, status: status.value, tag: tag.value }), sort.value as ProjectSort);
    grid.replaceChildren(...rows.map(card));
    empty.hidden = rows.length > 0;
    count.textContent = `${rows.length} of ${all.length} projects`;
  };
  for (const el of [search, status, tag, sort]) el.addEventListener(el === search ? "input" : "change", apply);
  reset.addEventListener("click", () => { search.value = ""; status.value = "all"; tag.value = "all"; sort.value = "featured"; apply(); });

  root.replaceChildren(
    h("div", { class: "toolbar" }, search, status, tag, sort, reset),
    count, grid, empty,
    ...(data.generatedAt ? [h("p", { class: "muted fine" }, `Live repository status refreshed ${new Date(data.generatedAt).toLocaleDateString("en", { dateStyle: "medium" })} by the Update Portfolio workflow (last push, stars and archived state).`)] : []),
  );
  apply();
}
