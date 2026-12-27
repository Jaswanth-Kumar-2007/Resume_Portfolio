// Validates profile, projects and blog content. Exits non-zero with a readable list on failure.
import { existsSync } from "node:fs";
import { p, readYaml, readJson, loadPosts } from "./lib.mjs";
import { validateProfile, validateExperience, validateProject, validatePost } from "./schema.mjs";

const problems = [];
const profile = readYaml(p("content", "profile.yml"));
problems.push(...validateProfile(profile));
if (profile.resume && !existsSync(p("public", profile.resume))) problems.push(`profile: resume file public/${profile.resume} not found`);

problems.push(...validateExperience(readYaml(p("content", "experience.yml")) ?? []));
if (existsSync(p("content", "linkedin.generated.json"))) problems.push(...validateExperience(readJson(p("content", "linkedin.generated.json"))).map((x) => "linkedin: " + x));
const listed = readYaml(p("content", "projects.yml")) ?? [];
listed.forEach((x, i) => problems.push(...validateProject(x, `projects[${i}] ${x?.repo ?? ""}`)));
const repos = new Set();
for (const x of listed) { if (repos.has(x.repo)) problems.push(`projects: duplicate repo ${x.repo}`); repos.add(x.repo); }
const liveFile = p("content", "live.generated.json");
if (existsSync(liveFile)) { try { readJson(liveFile); } catch { problems.push("content/live.generated.json is not valid JSON"); } }

const posts = loadPosts();
const slugs = new Set();
for (const post of posts) {
  if (slugs.has(post.slug)) problems.push(`blog: duplicate slug ${post.slug}`);
  slugs.add(post.slug);
  problems.push(...validatePost(post));
}
if (problems.length) {
  console.error("Content validation failed:\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log(`content valid: profile, ${listed.length} project(s), ${posts.length} post(s)`);
