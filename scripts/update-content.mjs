// "Update Portfolio" step: fetch LIVE facts from GitHub for the projects you listed in
// content/projects.yml, plus account stats and the contribution calendar, validate everything,
// and only then replace content/live.generated.json. A failed run leaves the last good file untouched.
import { writeFileSync, renameSync, existsSync, rmSync } from "node:fs";
import { p, readYaml, readJson } from "./lib.mjs";
import { validateProject, applyLive } from "./schema.mjs";

// Local runs: read .env if present (existing environment variables win). Never printed.
try { process.loadEnvFile(p(".env")); } catch { /* no .env file */ }

const OUT = process.env.PORTFOLIO_OUT_FILE || p("content", "live.generated.json");
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const API = "https://api.github.com";
const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "portfolio-updater",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function gh(path) {
  const res = await fetch(API + path, { headers });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return res.json();
}

/** Contribution calendar for the last year. Needs a token (GraphQL). Returns null when unavailable. */
async function contributions(user) {
  if (!token) return { data: null, why: "no token provided" };
  const query = `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch(API + "/graphql", { method: "POST", headers, body: JSON.stringify({ query, variables: { u: user } }) });
  if (!res.ok) return { data: null, why: `GraphQL HTTP ${res.status}` };
  const j = await res.json();
  const cal = j?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) return { data: null, why: j?.errors?.[0]?.message ?? "no calendar in response" };
  return { data: { total: cal.totalContributions, days: cal.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount])) } };
}

async function main() {
  const profile = readYaml(p("content", "profile.yml"));
  const owner = profile.github_user;
  const listed = readYaml(p("content", "projects.yml")) ?? [];

  // 1. validate what you wrote
  const problems = listed.flatMap((x, i) => validateProject(x, `projects[${i}] ${x?.repo ?? ""}`));
  if (problems.length) throw new Error("Invalid content/projects.yml:\n - " + problems.join("\n - "));
  console.log(`[1/4] ${listed.length} listed projects valid`);

  // 2. live status for each listed repository
  const live = {};
  for (const proj of listed) {
    const info = await gh(`/repos/${proj.repo}`);
    const merged = applyLive(proj, info);
    const bad = validateProject(merged, proj.repo);
    if (bad.length) throw new Error(bad.join("\n"));
    live[proj.repo] = { updated: merged.updated, stars: merged.stars, forks: merged.forks, archived: merged.archived, status: merged.status };
  }
  console.log(`[2/4] fetched live status for ${Object.keys(live).length} repositories`);

  // pinned repositories: warn (never fail) when one is not described in content/projects.yml
  if (token) {
    try {
      const r = await fetch(API + "/graphql", { method: "POST", headers, body: JSON.stringify({ query: `query($u:String!){user(login:$u){pinnedItems(first:6,types:REPOSITORY){nodes{... on Repository{nameWithOwner}}}}}`, variables: { u: owner } }) });
      const names = (await r.json())?.data?.user?.pinnedItems?.nodes?.map((n) => n.nameWithOwner) ?? [];
      const known = new Set(listed.map((x) => x.repo.toLowerCase()));
      for (const n of names) if (!known.has(n.toLowerCase())) console.warn(`warning: ${n} is pinned on GitHub but not listed in content/projects.yml`);
    } catch { /* optional check */ }
  }

  // 3. account stats + contributions
  const user = await gh(`/users/${owner}`);
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`/users/${owner}/repos?per_page=100&type=owner&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const own = repos.filter((r) => !r.fork);
  let cal = await contributions(owner);
  if (!cal.data) {
    // keep the previously saved calendar rather than dropping it
    const prev = existsSync(OUT) ? readJson(OUT)?.github?.contributions : null;
    if (prev) { console.warn(`warning: contributions unavailable (${cal.why}); kept previous calendar`); cal = { data: prev }; }
    else console.warn(`warning: contributions unavailable (${cal.why}); the site will say so`);
  }
  const github = {
    user: owner,
    followers: user.followers,
    publicRepos: user.public_repos,
    stars: own.reduce((s, r) => s + r.stargazers_count, 0),
    contributions: cal.data,
  };
  console.log(`[3/4] account stats fetched; contributions ${github.contributions ? `included (${github.contributions.total})` : "unavailable"}`);

  // 4. write atomically
  const tmp = OUT + ".tmp";
  writeFileSync(tmp, JSON.stringify({ generatedAt: new Date().toISOString(), live, github }, null, 2) + "\n");
  readJson(tmp);
  renameSync(tmp, OUT);
  console.log(`[4/4] wrote ${OUT}`);
}

main().catch((e) => {
  if (existsSync(OUT + ".tmp")) rmSync(OUT + ".tmp");
  console.error(`Update failed: ${e.message}`);
  console.error("The previous live.generated.json (if any) has been kept.");
  process.exitCode = 1;
});
