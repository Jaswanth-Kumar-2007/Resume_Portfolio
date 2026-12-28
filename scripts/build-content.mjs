import { join } from "node:path";
// Turns content/ (profile, blog, projects) into src/data/*.generated.json used by the site.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { p, readYaml, readJson, loadPosts, renderMarkdown, readingMinutes } from "./lib.mjs";
import { validatePost, applyLive } from "./schema.mjs";

const out = p("src", "data");
mkdirSync(out, { recursive: true });
const write = (name, value) => writeFileSync(join(out, name), JSON.stringify(value, null, 2) + "\n");

const profile = readYaml(p("content", "profile.yml"));
// skills may be written as plain names; the site always receives { name } objects
profile.skills = (profile.skills ?? []).map((g) => ({ ...g, items: (g.items ?? []).map((it) => (typeof it === "string" ? { name: it } : { name: it.name })) }));
write("profile.generated.json", profile);

const handWritten = readYaml(p("content", "experience.yml")) ?? [];
const liFile = p("content", "linkedin.generated.json");
const fromLinkedin = existsSync(liFile) ? readJson(liFile) : [];
const taken = new Set(handWritten.map((x) => x.id));
write("experience.generated.json", [...fromLinkedin.filter((x) => !taken.has(x.id)), ...handWritten]);

const posts = loadPosts()
  .filter((x) => !x.draft)
  .map((x) => {
    const problems = validatePost(x);
    if (problems.length) throw new Error(problems.join("\n"));
    const { html, toc } = renderMarkdown(x.markdown);
    return { slug: x.slug, title: x.title, date: x.date, tags: x.tags, summary: x.summary, minutes: readingMinutes(x.markdown), toc, html };
  })
  .sort((a, b) => b.date.localeCompare(a.date));
write("blog.generated.json", posts);

const listed = readYaml(p("content", "projects.yml")) ?? [];
const liveFile = p("content", "live.generated.json");
const liveData = existsSync(liveFile) ? readJson(liveFile) : { generatedAt: null, live: {}, github: null };
const projects = listed.map((x) => applyLive(x, null)).map((x) => ({ ...x, ...(liveData.live[x.repo] ?? {}) }));
write("projects.generated.json", { generatedAt: liveData.generatedAt, projects });
write("github.generated.json", liveData.github ?? null);
console.log(`content built: ${posts.length} post(s), ${projects.length} project(s)`);

// robots.txt and sitemap.xml from profile.site_url
const site = String(profile.site_url).replace(/\/$/, "");
const pub = p("public");
writeFileSync(join(pub, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
const urls = [site + "/"];
writeFileSync(join(pub, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
