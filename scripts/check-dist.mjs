// Post-build sanity checks on dist/: required files, SEO tags, and no leaked secrets.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { p } from "./lib.mjs";

const dist = p("dist");
const problems = [];
const need = ["index.html", "Assets/Jaswanth_Kumar_Resume.pdf", "robots.txt", "sitemap.xml"];
for (const f of need) if (!existsSync(join(dist, f))) problems.push(`missing dist/${f}`);
const html = readFileSync(join(dist, "index.html"), "utf8");
for (const re of [/<title>[^<]{10,}/, /name="description"/, /property="og:title"/, /rel="canonical"/, /application\/ld\+json/])
  if (!re.test(html)) problems.push(`index.html lacks ${re}`);

const walk = (d) => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
const secretRe = /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|VERCEL_TOKEN\s*[:=]|Bearer\s+[A-Za-z0-9._-]{20,})/;
for (const f of walk(dist).filter((x) => /\.(js|css|html|json|xml|txt)$/.test(x)))
  if (secretRe.test(readFileSync(f, "utf8"))) problems.push(`possible secret in ${f}`);
if (problems.length) { console.error("dist check failed:\n - " + problems.join("\n - ")); process.exit(1); }
console.log("dist check passed");
