import { $, h } from "../lib/dom";
import type { GithubSnapshot, Project } from "../types";

const API = "https://api.github.com";
const CACHE_KEY = "gh-live-v1";
const TTL = 60 * 60 * 1000;   // an hour: one anonymous API call per visitor per hour at most

type Live = Pick<GithubSnapshot, "followers" | "publicRepos">;

/**
 * The page never depends on this call. It renders from the snapshot saved by the Update Portfolio workflow
 * (which uses a token), then tries to refresh two counters. Anonymous GitHub API calls are limited to 60 an hour
 * per IP address, so the answer is cached in sessionStorage and failures are silent.
 */
async function live(user: string, signal: AbortSignal): Promise<Live | null> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? "null") as { at: number; user: string; v: Live } | null;
    if (cached && cached.user === user && Date.now() - cached.at < TTL) return cached.v;
  } catch { /* storage unavailable */ }
  try {
    const res = await fetch(`${API}/users/${user}`, { signal });
    if (!res.ok) return null;
    const u = (await res.json()) as { followers: number; public_repos: number };
    const v = { followers: u.followers, publicRepos: u.public_repos };
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), user, v })); } catch { /* ignore */ }
    return v;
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
      : h("p", { class: "muted" }, "The contribution calendar is filled in by the Update Portfolio workflow using a GitHub token and has not been generated yet. See ", h("a", { href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, "the GitHub profile"), "."),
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

  if (!snapshot) {
    root.replaceChildren(h("div", { class: "notice" }, h("p", {}, "GitHub statistics have not been generated yet. They are saved by the manual “Update Portfolio” workflow, so visitors never depend on GitHub’s rate limits."), profileLink));
    return () => ctrl.abort();
  }
  const note = "Saved by the Update Portfolio workflow, so this page does not depend on GitHub’s rate-limited API.";
  root.replaceChildren(view(snapshot, user, featured, note, generatedAt), profileLink);          // instant, from the snapshot
  void live(user, ctrl.signal).then((fresh) => {
    if (!fresh || ctrl.signal.aborted) return;
    root.replaceChildren(view({ ...snapshot, ...fresh }, user, featured, "Follower and repository counts refreshed from the public GitHub API; everything else is from the last workflow update.", generatedAt), profileLink);
  });
  return () => ctrl.abort();
}
