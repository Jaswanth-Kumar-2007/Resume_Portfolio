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
