// Shared validation used by scripts and tests. Pure functions, no I/O.
export const STATUSES = ["active", "ongoing", "completed", "in-progress", "archived", "experimental"];
const URL_RE = /^https?:\/\/[^\s]+$/i;

const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isArr = (v) => Array.isArray(v);

/** @returns {string[]} list of problems (empty = valid) */
export function validateProject(p, where = "project") {
  const e = [];
  if (!p || typeof p !== "object") return [`${where}: must be an object`];
  if (!isStr(p.repo) || !/^[\w.-]+\/[\w.-]+$/.test(p.repo)) e.push(`${where}: repo must look like "owner/name"`);
  if (!isStr(p.title)) e.push(`${where}: title is required`);
  if (!isStr(p.summary)) e.push(`${where}: summary is required`);
  else if (p.summary.length > 600) e.push(`${where}: summary is longer than 600 characters`);
  if (!STATUSES.includes(p.status)) e.push(`${where}: status must be one of ${STATUSES.join(", ")}`);
  if (typeof p.featured !== "boolean") e.push(`${where}: featured must be true or false`);
  if (p.hidden !== undefined && typeof p.hidden !== "boolean") e.push(`${where}: hidden must be true or false`);
  if (p.skills !== undefined && !(isArr(p.skills) && p.skills.every(isStr))) e.push(`${where}: skills must be a list of strings`);
  if ("stack" in p) e.push(`${where}: "stack" is not used; list what you learnt under "skills"`);
  if (p.tags !== undefined && !(isArr(p.tags) && p.tags.every(isStr))) e.push(`${where}: tags must be a list of strings`);
  for (const [k, v] of Object.entries(p.links ?? {})) {
    if (!["github", "live", "demo", "docs"].includes(k)) e.push(`${where}: unknown link "${k}"`);
    else if (!URL_RE.test(String(v))) e.push(`${where}: link "${k}" is not an http(s) URL`);
  }
  if (p.case_study !== undefined) {
    const cs = p.case_study;
    const text = ["why", "problem", "how_it_works", "contribution"];
    const lists = ["features", "decisions", "challenges", "limitations", "future"];
    if (!cs || typeof cs !== "object" || isArr(cs)) e.push(`${where}: case_study must be an object`);
    else {
      for (const k of Object.keys(cs)) if (![...text, ...lists].includes(k)) e.push(`${where}: unknown case_study field "${k}"`);
      for (const k of text) if (cs[k] !== undefined && !isStr(cs[k])) e.push(`${where}: case_study.${k} must be text`);
      for (const k of lists) if (cs[k] !== undefined && !(isArr(cs[k]) && cs[k].every(isStr))) e.push(`${where}: case_study.${k} must be a list of strings`);
    }
  }
  return e;
}

export function validateProfile(p) {
  const e = [];
  if (!p || typeof p !== "object") return ["profile: must be an object"];
  for (const k of ["name", "headline", "positioning", "github_user"]) if (!isStr(p[k])) e.push(`profile: ${k} is required`);
  if (p.resume && !/^https:\/\/\S+$/i.test(String(p.resume))) e.push("profile: resume must be an https:// link (a Google Drive share link works), or empty to hide the Resume buttons");
  for (const k of ["github", "linkedin"]) if (!URL_RE.test(String(p.links?.[k] ?? ""))) e.push(`profile: links.${k} must be an http(s) URL`);
  if (p.links?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.links.email)) e.push("profile: links.email is not a valid email");
  if (!isArr(p.about?.paragraphs) || p.about.paragraphs.length === 0) e.push("profile: about.paragraphs must be a non-empty list");
  if (!isArr(p.education) || p.education.length === 0) e.push("profile: education must be a non-empty list");
  const ids = new Set();
  for (const ed of p.education ?? []) {
    if (!isStr(ed.id) || !isStr(ed.title) || !isStr(ed.institution)) e.push(`profile: education entry needs id, title and institution`);
    if (ids.has(ed.id)) e.push(`profile: duplicate education id "${ed.id}"`);
    ids.add(ed.id);
  }
  if (p.about?.facts !== undefined && !(isArr(p.about.facts) && p.about.facts.every((x) => isStr(x?.label) && isStr(x?.value)))) e.push("profile: about.facts need label and value");
  if (p.achievements !== undefined) {
    if (!isArr(p.achievements)) e.push("profile: achievements must be a list");
    for (const a of p.achievements ?? []) if (!isStr(a?.id) || !isStr(a?.title) || !isStr(a?.description)) e.push("profile: each achievement needs id, title and description");
  }
  if (!isArr(p.skills) || p.skills.length === 0) e.push("profile: skills must be a non-empty list");
  for (const g of p.skills ?? []) {
    if (!isStr(g.id) || !isStr(g.label) || !isArr(g.items)) e.push(`profile: skill group needs id, label and items`);
    for (const it of g.items ?? []) {
      if (!isStr(typeof it === "string" ? it : it?.name)) { e.push(`profile: skill in "${g.id}" needs a name`); continue; }
      if (typeof it === "string") continue;
      for (const bad of ["level", "percent", "percentage", "score", "proficiency"])
        if (bad in it) e.push(`profile: skill "${it.name}" must not carry "${bad}" (no invented proficiency numbers)`);
    }
  }
  return e;
}

export function validateExperience(list) {
  const e = [];
  if (!isArr(list)) return ["experience: must be a list"];
  const ids = new Set();
  list.forEach((x, i) => {
    const w = `experience[${i}]`;
    if (!isStr(x?.id) || !isStr(x?.role) || !isStr(x?.org) || !isStr(x?.category)) e.push(`${w}: id, category, role and org are required`);
    if (x?.project !== undefined && !/^[\w.-]+\/[\w.-]+$/.test(String(x.project))) e.push(`${w}: project must look like "owner/name"`);
    if (ids.has(x?.id)) e.push(`${w}: duplicate id "${x.id}"`);
    ids.add(x?.id);
    if (x?.points !== undefined && !(isArr(x.points) && x.points.every(isStr))) e.push(`${w}: points must be a list of strings`);
  });
  return e;
}

export function validatePost(post) {
  const e = [];
  const w = `blog/${post.slug}`;
  if (!isStr(post.title)) e.push(`${w}: title is required`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date ?? "")) e.push(`${w}: date must be YYYY-MM-DD`);
  if (!isArr(post.tags) || post.tags.length === 0) e.push(`${w}: tags must be a non-empty list`);
  if (!isStr(post.summary)) e.push(`${w}: summary is required`);
  if (!isStr(post.markdown) || post.markdown.trim().length < 80) e.push(`${w}: body is too short`);
  return e;
}

/** Adds LIVE facts from the GitHub API to a hand-written project. Never touches text, skills or stack. */
export function applyLive(project, info) {
  const links = { github: `https://github.com/${project.repo}`, ...(project.links ?? {}) };
  if (!info) return { ...project, links };
  return {
    ...project,
    links,
    status: info.archived ? "archived" : project.status,
    updated: info.pushed_at ? String(info.pushed_at).slice(0, 10) : undefined,
    stars: info.stargazers_count ?? 0,
    forks: info.forks_count ?? 0,
    archived: !!info.archived,
  };
}
