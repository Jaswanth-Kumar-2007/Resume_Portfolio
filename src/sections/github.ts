import { $, h } from "../lib/dom";
import type { GithubSnapshot } from "../types";

const API = "https://api.github.com";
const CACHE_KEY = "gh-live-v1";
const TTL = 60 * 60 * 1000;   // an hour: one anonymous API call per visitor per hour at most

type Live = Pick<GithubSnapshot, "followers" | "publicRepos">;
type Calendar = NonNullable<GithubSnapshot["contributions"]>;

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

const MARK = '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (iso: string) => new Date(iso + "T00:00:00Z");

/** Quartile-style levels like GitHub: 0 for none, then 1–4 by how busy the day was relative to the busiest. */
export function level(n: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (n <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((n / Math.max(1, max)) * 4))) as 1 | 2 | 3 | 4;
}

/** Longest run and the current run of consecutive days with at least one contribution. */
export function streaks(days: [string, number][]): { longest: number; current: number } {
  let longest = 0, run = 0;
  for (const [, n] of days) { run = n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const n = (days[i] as [string, number])[1];
    if (n > 0) current++; else if (i === days.length - 1) continue; else break;     // today may simply not have happened yet
  }
  return { longest, current };
}

function describeDay(date: string, n: number): string {
  const d = utc(date);
  const when = d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `${n === 0 ? "No contributions" : `${n} contribution${n === 1 ? "" : "s"}`} on ${when}`;
}

function calendar(c: Calendar): HTMLElement {
  const max = Math.max(1, ...c.days.map((d) => d[1]));
  // columns are weeks (Sunday first), rows are weekdays, like GitHub
  const grid = h("div", { class: "cg", role: "img", "aria-label": `Contribution calendar: ${c.total} contributions in the last year. Busiest day ${max}.` });
  const labels = h("div", { class: "cg-months", "aria-hidden": "true" });
  let col = 0, lastMonth = -1;
  c.days.forEach(([date, n], i) => {
    const d = utc(date), wd = d.getUTCDay();
    if (i > 0 && wd === 0) col++;
    const m = d.getUTCMonth();
    if (m !== lastMonth && (wd === 0 || i === 0) && d.getUTCDate() <= 7) { labels.append(h("span", { style: `grid-column:${col + 1}` }, MONTHS[m] as string)); lastMonth = m; }
    else if (m !== lastMonth && i === 0) lastMonth = m;
    grid.append(h("i", { class: `cell l${level(n, max)}`, style: `grid-column:${col + 1};grid-row:${wd + 1}`, "data-d": date, "data-n": String(n) }));
  });
  const cols = col + 1;
  grid.style.setProperty("--cols", String(cols)); labels.style.setProperty("--cols", String(cols));

  const tip = h("div", { class: "cg-tip", role: "presentation", hidden: true });
  const show = (cell: HTMLElement) => {
    tip.textContent = describeDay(cell.dataset.d as string, Number(cell.dataset.n));
    tip.hidden = false;
    const host = tip.parentElement as HTMLElement, hr = host.getBoundingClientRect(), r = cell.getBoundingClientRect();
    const x = r.left - hr.left + r.width / 2;
    tip.style.left = `${Math.min(hr.width - tip.offsetWidth / 2 - 4, Math.max(tip.offsetWidth / 2 + 4, x))}px`;
    tip.style.top = `${r.top - hr.top - 8}px`;
    tip.dataset.show = "1";
  };
  const hide = () => { delete tip.dataset.show; tip.hidden = true; };
  grid.addEventListener("pointerover", (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>(".cell"); if (t) show(t); });
  grid.addEventListener("pointerleave", hide);
  grid.addEventListener("pointerdown", (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>(".cell"); if (t) show(t); });   // touch

  const days = h("div", { class: "cg-days", "aria-hidden": "true" }, ...DAYS.map((d, i) => h("span", { style: `grid-row:${i + 1}` }, i % 2 ? d : "")));
  const scroller = h("div", { class: "cg-scroll" }, h("div", { class: "cg-inner" }, labels, h("div", { class: "cg-body" }, days, grid)));
  requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });          // newest weeks first on narrow screens
  const legend = h("div", { class: "cg-legend" }, h("span", {}, "Less"), ...[0, 1, 2, 3, 4].map((l) => h("i", { class: `cell l${l}` })), h("span", {}, "More"));
  return h("div", { class: "cg-wrap" }, scroller, tip, legend);
}

function view(s: Partial<GithubSnapshot>, user: string, note: string, generatedAt: string | null): HTMLElement {
  const stat = (k: string, v: number | string | undefined) => h("div", { class: "gstat" }, h("b", {}, v === undefined ? "–" : String(v)), h("span", {}, k));
  const c = s.contributions;
  const st = c ? streaks(c.days) : null;
  const best = c ? c.days.reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0] as [string, number]) : null;
  return h("div", { class: "gh" },
    h("div", { class: "gh-head" },
      (() => { const m = h("span", { class: "gh-mark" }); m.innerHTML = MARK; return m; })(),
      h("div", {}, h("a", { class: "gh-user", href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, user),
        h("p", { class: "muted gh-sub" }, c ? `${c.total} contributions in the last year` : "Contribution calendar not generated yet")),
      h("a", { class: "btn btn-sm", href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, "Open profile ↗")),
    c ? calendar(c)
      : h("p", { class: "muted" }, "The contribution calendar is filled in by the Update Portfolio workflow using a GitHub token and has not been generated yet."),
    h("div", { class: "gstats" },
      stat("Public repos", s.publicRepos), stat("Stars earned", s.stars), stat("Followers", s.followers),
      ...(st && best ? [stat("Longest streak", `${st.longest} days`), stat("Current streak", `${st.current} days`), stat("Busiest day", best[1] > 0 ? `${best[1]}` : "–")] : [])),
    h("p", { class: "muted fine" }, note, generatedAt ? ` Last workflow update: ${new Date(generatedAt).toLocaleDateString("en", { dateStyle: "medium" })}.` : ""),
  );
}

export function renderGithub(user: string, snapshot: GithubSnapshot | null, generatedAt: string | null): () => void {
  const root = $("#github-root");
  const ctrl = new AbortController();
  const profileLink = h("a", { class: "btn", href: `https://github.com/${user}`, target: "_blank", rel: "noopener noreferrer" }, "Open GitHub profile ↗");

  if (!snapshot) {
    root.replaceChildren(h("div", { class: "notice" }, h("p", {}, "GitHub statistics have not been generated yet. They are saved by the manual “Update Portfolio” workflow, so visitors never depend on GitHub’s rate limits."), profileLink));
    return () => ctrl.abort();
  }
  const note = "Saved by the Update Portfolio workflow, so this page does not depend on GitHub’s rate-limited API.";
  root.replaceChildren(view(snapshot, user, note, generatedAt));          // instant, from the snapshot
  void live(user, ctrl.signal).then((fresh) => {
    if (!fresh || ctrl.signal.aborted) return;
    root.replaceChildren(view({ ...snapshot, ...fresh }, user, "Follower and repository counts refreshed from the public GitHub API; everything else is from the last workflow update.", generatedAt));
  });
  return () => ctrl.abort();
}
