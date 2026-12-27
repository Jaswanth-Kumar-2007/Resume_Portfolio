// Used by the "Update Blog" workflow. When a title is typed into the form it writes a new post to content/blog/<slug>.md;
// with the title blank it does nothing (the workflow then simply republishes the posts already in the repository).
// Values arrive through environment variables. In the body, type \n for a line break (the form field is one line).
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { p, slugify } from "./lib.mjs";
import { validatePost } from "./schema.mjs";

const clean = (s) => String(s ?? "").trim();

export function buildPost(input, today = new Date().toISOString().slice(0, 10)) {
  const title = clean(input.title);
  const slug = slugify(clean(input.slug) || title).replace(/-+/g, "-");
  if (!slug) throw new Error("could not make a file name from the title");
  const tags = clean(input.tags).split(",").map((t) => t.trim().toLowerCase().replace(/\s+/g, "-")).filter(Boolean);
  const summary = clean(input.summary);
  const body = clean(input.body).replace(/\\n/g, "\n");
  const date = clean(input.date) || today;
  const problems = validatePost({ slug, title, date, tags, summary, markdown: body });
  if (problems.length) throw new Error("The post is not valid:\n - " + problems.join("\n - "));
  const q = (s) => JSON.stringify(s);
  const text = `---\ntitle: ${q(title)}\ndate: ${date}\ntags: [${tags.join(", ")}]\nsummary: ${q(summary)}\n---\n\n${body}\n`;
  return { slug, text };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!clean(process.env.POST_TITLE)) console.log("No title given: not adding a post. Existing posts will be republished.");
  else {
    const { slug, text } = buildPost({ title: process.env.POST_TITLE, slug: process.env.POST_SLUG, tags: process.env.POST_TAGS, summary: process.env.POST_SUMMARY, body: process.env.POST_BODY, date: process.env.POST_DATE });
    const dir = process.env.BLOG_DIR || p("content", "blog");           // BLOG_DIR is only for tests and dry runs
    const file = join(dir, `${slug}.md`);
    if (existsSync(file)) throw new Error(`${slug}.md already exists in the blog folder: pick another title or slug`);
    writeFileSync(file, text);
    console.log(`Added ${file}`);
  }
}
