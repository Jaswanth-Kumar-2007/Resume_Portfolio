import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { marked } from "marked";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const p = (...a) => join(ROOT, ...a);
export const readYaml = (f) => YAML.parse(readFileSync(f, "utf8"));
export const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));

export const slugify = (s) =>
  String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");

/** Split `---` front matter from the body. */
export function splitFrontMatter(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return { data: {}, body: raw };
  return { data: YAML.parse(m[1]) ?? {}, body: m[2] };
}

export function readingMinutes(markdown) {
  const words = markdown.replace(/```[\s\S]*?```/g, " code ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Render markdown to HTML, collecting an h2/h3 table of contents. Raw HTML in posts is escaped. */
export function renderMarkdown(markdown) {
  const toc = [];
  const used = new Map();
  const renderer = new marked.Renderer();
  renderer.html = ({ text }) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  renderer.heading = function ({ tokens, depth, text }) {
    let id = slugify(text) || "section";
    const n = used.get(id) ?? 0;
    used.set(id, n + 1);
    if (n) id = `${id}-${n}`;
    if (depth === 2 || depth === 3) toc.push({ id, text: text.replace(/[*_`]/g, ""), depth });
    return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
  };
  renderer.link = function ({ href, title, tokens }) {
    const safe = /^(https?:|mailto:|#|\/)/i.test(href) ? href : "#";
    const ext = /^https?:/i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a href="${safe}"${title ? ` title="${title}"` : ""}${ext}>${this.parser.parseInline(tokens)}</a>`;
  };
  const html = marked.parse(markdown, { renderer, async: false });
  return { html, toc };
}

export function loadPosts(dir = p("content", "blog")) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") || f.endsWith(".mdx"))
    .map((f) => {
      const { data, body } = splitFrontMatter(readFileSync(join(dir, f), "utf8"));
      const slug = f.replace(/\.mdx?$/, "");
      const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date ?? "");
      return { slug, title: data.title, date, tags: data.tags, summary: data.summary, draft: data.draft === true, markdown: body };
    });
}

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, newlines inside quotes). Returns rows of strings. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

/** Turns the rows of LinkedIn's "Positions.csv" export into experience entries (newest first as exported). */
export function positionsToExperience(rows) {
  const hi = rows.findIndex((r) => r.some((c) => c.trim().toLowerCase() === "company name"));
  if (hi < 0) throw new Error('Positions.csv: could not find the header row (expected a "Company Name" column)');
  const head = rows[hi].map((c) => c.trim().toLowerCase());
  const col = (name) => head.indexOf(name);
  const ci = col("company name"), ti = col("title"), di = col("description"), li = col("location"), si = col("started on"), fi = col("finished on");
  if (ci < 0 || ti < 0) throw new Error("Positions.csv: needs Company Name and Title columns");
  const seen = new Map();
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const org = (r[ci] ?? "").trim(), role = (r[ti] ?? "").trim();
    if (!org || !role) continue;
    const start = si >= 0 ? (r[si] ?? "").trim() : "", end = fi >= 0 ? (r[fi] ?? "").trim() : "";
    let id = "li-" + slugify(`${org} ${role}`).slice(0, 60);
    const n = (seen.get(id) ?? 0) + 1; seen.set(id, n); if (n > 1) id += `-${n}`;
    const desc = di >= 0 ? (r[di] ?? "").trim() : "";
    const points = desc ? desc.split(/\r?\n+/).map((l) => l.replace(/^\s*[-•*·]\s*/, "").trim()).filter(Boolean) : [];
    /** @type {Record<string, unknown>} */
    const e = { id, category: "Work experience", role, org, period: [start, end || (start ? "present" : "")].filter(Boolean).join(" – ") || "Dates not listed" };
    const loc = li >= 0 ? (r[li] ?? "").trim() : "";
    if (loc) e.location = loc;
    if (points.length) e.points = points;
    out.push(e);
  }
  return out;
}
