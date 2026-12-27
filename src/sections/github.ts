import { $, h } from "../lib/dom";
import type { GithubSnapshot, Project } from "../types";

const API = "https://api.github.com";

/** Fresh account numbers from the public API. Returns null on any failure (rate limit, offline). */
async function live(user: string, signal: AbortSignal): Promise<Pick<GithubSnapshot, "followers" | "publicRepos"> | null> {
  try {
    const res = await fetch(`${API}/users/${user}`, { signal });
    if (!res.ok) return null;
    const u = (await res.json()) as { followers: number; public_repos: number };
    return { followers: u.followers, publicRepos: u.public_repos };
  } catch { return null; }
}

function heat(c: NonNullable<GithubSnapshot["contributions"]>): HTMLElement {
  const max = Math.max(1, ...c.days.map((d) => d[1]));
  const cells = c.days.map(([date, n]) => h("i", { class: `hm l${n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4))}`, title: `${n} contribution${n === 1 ? "" : "s"} on ${date}` }));
  return h("div", { class: "heat-wrap" }, h("p", { class: "muted" }, `${c.total} contributions in the last year`), h("div", { class: "heat", role: "img", "aria-label": `Contribution calendar, ${c.total} contributions in the last year` }, ...cells));
}

function view(s: Partial<GithubSnapshot>, user: string, featured: Project[], note: string, generatedAt: string | null): HTMLElement {
  const stat = (k: string, v: number | undefined) => h("div", { class: "stat" }, h("b", {}, v === undefined ? "–" : String(v)), h("span", {}, k));
  return h("div", { class: "gh" },
    h("div", { class: "stats" }, stat("Public repos", s.publicRepos), stat("Stars earned", s.stars), stat("Followers", s.followers)),
    s.contributions
      ? heat(s.contributions)
      : h("p", { class: "muted" }, "The contribution calendar is filled in by the Update Portfolio workflow using a GitHub token, and has not been generated yet. See ", h("a", { href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, "the GitHub profile"), "."),
    featured.length ? h("div", {},
      h("h3", { class: "sub" }, "Featured repositories"),
      h("ul", { class: "cards cards-sm" }, ...featured.map((p) => h("li", { class: "card" },
        h("h3", {}, h("a", { href: p.links?.github ?? `https://github.com/${p.repo}`, target: "_blank", rel: "noopener noreferrer" }, p.title)),
        h("p", { class: "card-sum" }, p.summary),
        h("p", { class: "muted fine" }, [p.updated ? `Last push ${p.updated}` : null, p.archived ? "archived" : p.status, `★ ${p.stars ?? 0}`].filter(Boolean).join(" · ")))))) : null,
    h("p", { class: "muted fine" }, note, generatedAt ? ` Last workflow update: ${new Date(generatedAt).toLocaleDateString("en", { dateStyle: "medium" })}.` : ""),
  );
}

export function renderGithub(user: string, snapshot: GithubSnapshot | null, projects: Project[], generatedAt: string | null): () => void {
  const root = $("#github-root");
  const ctrl = new AbortController();
  const featured = projects.filter((p) => p.featured);
  const profileLink = h("a", { class: "btn", href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, "Open GitHub profile ↗");
  root.replaceChildren(h("p", { class: "muted", role: "status" }, "Loading GitHub activity…"));

  void live(user, ctrl.signal).then((fresh) => {
    if (ctrl.signal.aborted) return;
    if (fresh) root.replaceChildren(view({ ...snapshot, ...fresh }, user, featured, "Account counts fetched live from the public GitHub API; calendar and repository status from the last workflow update.", generatedAt), profileLink);
    else if (snapshot) root.replaceChildren(view(snapshot, user, featured, "GitHub’s live API is unavailable (rate-limited or offline), so this is the snapshot saved by the last workflow update.", generatedAt), profileLink);
    else root.replaceChildren(h("div", { class: "notice", role: "alert" }, h("p", {}, "GitHub activity could not be loaded right now. This is usually a temporary API rate limit."), profileLink));
  });
  return () => ctrl.abort();
}
