import { $, h } from "../lib/dom";
import { filterProjects, sortProjects, uniqueTags, type ProjectSort } from "../lib/filters";
import type { Project, ProjectsData } from "../types";

const STATUS_LABEL: Record<string, string> = { active: "Active", ongoing: "Ongoing", completed: "Completed", "in-progress": "In progress", archived: "Archived", experimental: "Experimental" };

function card(p: Project): HTMLElement {
  const li = h("li", { class: "card" + (p.featured ? " card-featured" : "") });
  const kids: (HTMLElement | null)[] = [
    h("div", { class: "card-top" },
      h("span", { class: `status status-${p.status}` }, STATUS_LABEL[p.status] ?? p.status),
      p.featured ? h("span", { class: "badge badge-feat" }, "Featured") : null),
    h("h3", {}, p.title),
    h("p", { class: "card-sum" }, p.summary),
    p.skills?.length ? h("div", {}, h("p", { class: "learned" }, "What I practised"), h("ul", { class: "stack" }, ...p.skills.map((s) => h("li", {}, s)))) : null,
    p.updated ? h("p", { class: "muted fine card-meta" }, `Last pushed ${new Date(p.updated + "T00:00:00Z").toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })}${p.forks ? ` · ⑂ ${p.forks}` : ""}`) : null,
    h("div", { class: "card-links" },
      p.links?.github ? h("a", { href: p.links.github, target: "_blank", rel: "noopener noreferrer" }, "GitHub ↗") : null,
      p.links?.live ? h("a", { href: p.links.live, target: "_blank", rel: "noopener noreferrer" }, "Live ↗") : null,
      p.links?.demo ? h("a", { href: p.links.demo, target: "_blank", rel: "noopener noreferrer" }, "Demo ↗") : null,
      p.links?.docs ? h("a", { href: p.links.docs, target: "_blank", rel: "noopener noreferrer" }, "Docs ↗") : null,
      p.stars ? h("span", { class: "muted" }, `★ ${p.stars}`) : null),
  ];
  for (const k of kids) if (k) li.append(k);
  return li;
}

export function renderProjects(data: ProjectsData): void {
  const root = $("#projects-root");
  const all = data.projects;
  if (all.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "No projects are published yet.")); return; }

  const search = h("input", { type: "search", id: "p-q", placeholder: "Search projects", "aria-label": "Search projects", autocomplete: "off" });
  const mk = (id: string, label: string, opts: [string, string][]) => {
    const sel = h("select", { id, "aria-label": label }, ...opts.map(([v, t]) => h("option", { value: v }, t)));
    return sel;
  };
  const status = mk("p-status", "Filter by status", [["all", "All statuses"], ...[...new Set(all.map((x) => x.status))].map((s): [string, string] => [s, STATUS_LABEL[s] ?? s])]);
  const tag = mk("p-tag", "Filter by tag", [["all", "All tags"], ...uniqueTags(all).map((t): [string, string] => [t, t])]);
  const sort = mk("p-sort", "Sort projects", [["featured", "Featured first"], ["recent", "Recently updated"], ["stars", "Most stars"], ["title", "Title A–Z"]]);
  const list = h("ul", { class: "cards" });
  const count = h("p", { class: "muted", "aria-live": "polite" });
  const empty = h("p", { class: "empty", hidden: true }, "No projects match these filters.");
  const reset = h("button", { class: "btn btn-sm btn-ghost", type: "button" }, "Clear");

  const apply = () => {
    const rows = sortProjects(filterProjects(all, { query: search.value, status: status.value, tag: tag.value }), sort.value as ProjectSort);
    list.replaceChildren(...rows.map(card));
    empty.hidden = rows.length > 0;
    count.textContent = `${rows.length} of ${all.length} projects`;
  };
  for (const el of [search, status, tag, sort]) el.addEventListener(el === search ? "input" : "change", apply);
  reset.addEventListener("click", () => { search.value = ""; status.value = "all"; tag.value = "all"; sort.value = "featured"; apply(); });

  root.replaceChildren(
    h("div", { class: "toolbar" }, search, status, tag, sort, reset),
    count, list, empty,
    ...(data.generatedAt ? [h("p", { class: "muted fine" }, `Live repository status refreshed ${new Date(data.generatedAt).toLocaleDateString("en", { dateStyle: "medium" })} by the Update Portfolio workflow (last push, stars and archived state).`)] : []),
  );
  apply();
}
