import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import YAML from "yaml";

const profile = YAML.parse(readFileSync("content/profile.yml", "utf8")) as { site_url: string; name: string; headline: string; positioning: string };

/** Replaces %SITE_URL% etc. in index.html from content/profile.yml (single source of truth). */
function profileTokens(): Plugin {
  return {
    name: "profile-tokens",
    transformIndexHtml: (html) =>
      html
        .replaceAll("%SITE_URL%", profile.site_url.replace(/\/$/, ""))
        .replaceAll("%NAME%", profile.name)
        .replaceAll("%HEADLINE%", profile.headline),
  };
}

const readJson = <T>(f: string, fallback: T): T => { try { return JSON.parse(readFileSync(f, "utf8")) as T; } catch { return fallback; } };
const esc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Writes the real content (from the generated JSON) into the empty section roots of index.html at build time, so search
 * engines and no-JS visitors get the full page in the first HTML response. The app replaces these nodes when it mounts
 * (every render function uses replaceChildren), so nothing is duplicated and index.html stays the single template.
 */
function staticContent(): Plugin {
  return {
    name: "static-content",
    transformIndexHtml: (html) => {
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const prof = readJson<any>("src/data/profile.generated.json", null);
      if (!prof) return html;
      const proj = readJson<any>("src/data/projects.generated.json", { projects: [] }).projects.filter((x: any) => !x.hidden);
      const exp = readJson<any[]>("src/data/experience.generated.json", []);
      const posts = readJson<any[]>("src/data/blog.generated.json", []);
      const link = (href: string, label: string) => `<a href="${esc(href)}">${esc(label)}</a>`;
      const fill = (open: string, inner: string) => { if (!html.includes(open)) return; html = html.replace(open, open + inner); };
      fill('id="hero-lede">', esc(prof.positioning));
      fill('id="meta-loc">', esc(prof.location));
      fill('id="about-tagline">', esc(prof.about?.tagline));
      fill('id="about-body" class="prose">', (prof.about?.paragraphs ?? []).map((t: string) => `<p>${esc(t)}</p>`).join(""));
      fill('id="about-interests" aria-label="Interests">', (prof.about?.interests ?? []).map((t: string) => `<li class="chip">${esc(t)}</li>`).join(""));
      fill('id="about-goal">', esc(prof.about?.goals));
      fill('<dl id="about-facts">', (prof.about?.facts ?? []).map((f: any) => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join(""));
      fill('<div id="skills-root">', (prof.skills ?? []).map((g: any) => `<h3>${esc(g.label)}</h3><ul>${g.items.map((i: any) => `<li>${esc(i.name)}</li>`).join("")}</ul>`).join(""));
      fill('<div id="projects-root">', `<ul>${proj.map((x: any) => `<li><h3>${esc(x.title)}</h3><p>${esc(x.summary)}</p>${x.links?.github ? link(x.links.github, "Source on GitHub") : ""} ${x.links?.live ? link(x.links.live, "Live demo") : ""}</li>`).join("")}</ul>`);
      fill('<div id="experience-root">', `<ul>${exp.map((x) => `<li><h3>${esc(x.role)} · ${esc(x.org)}</h3><p>${esc(x.period ?? "")}</p>${(x.points ?? []).map((t: string) => `<p>${esc(t)}</p>`).join("")}</li>`).join("")}</ul>`);
      fill('<div id="education-root">', `<ul>${(prof.education ?? []).map((e: any) => `<li><h3>${esc(e.title)} · ${esc(e.institution)}</h3><p>${esc(e.period ?? "")} ${e.cgpa ? "· CGPA " + esc(e.cgpa) : ""}</p><p>${esc(e.detail ?? "")}</p></li>`).join("")}</ul>`);
      fill('<div id="achievements-root">', `<ul>${(prof.achievements ?? []).map((a: any) => `<li><h3>${esc(a.title)}</h3><p>${esc(a.description)}</p></li>`).join("")}</ul>`);
      fill('<div id="writing-root">', `<ul>${posts.map((p) => `<li><h3>${link("#/writing/" + p.slug, p.title)}</h3><p>${esc(p.summary)}</p></li>`).join("")}</ul>`);
      fill('<div id="contact-root">', `<ul>${[["GitHub", prof.links?.github], ["LinkedIn", prof.links?.linkedin], ["Instagram", prof.links?.instagram], ["Email", prof.links?.email ? "mailto:" + prof.links.email : ""]].filter(([, h]) => h).map(([l, h]) => `<li>${link(h as string, l as string)}</li>`).join("")}</ul>`);
      return html;
    },
  };
}

export default defineConfig({
  plugins: [profileTokens(), staticContent()],
  build: { assetsDir: "bundle", target: "es2022", chunkSizeWarningLimit: 700, sourcemap: false },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
} as never);
