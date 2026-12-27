import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateProfile, validateProject, validatePost, validateExperience, applyLive } from "../scripts/schema.mjs";
import { renderMarkdown, readingMinutes, splitFrontMatter, slugify } from "../scripts/lib.mjs";
import YAML from "yaml";
const readYaml = (f: string) => YAML.parse(readFileSync(f, "utf8"));

const profile = YAML.parse(readFileSync("content/profile.yml", "utf8"));
const good = { repo: "o/n", title: "T", summary: "S", status: "active", featured: false, links: { github: "https://github.com/o/n" } };

describe("content validation", () => {
  it("shipped profile is valid", () => expect(validateProfile(profile)).toEqual([]));
  it("rejects proficiency numbers on skills", () => {
    const bad = structuredClone(profile);
    bad.skills[0].items[0] = { name: "Python", percent: 90 };
    expect(validateProfile(bad).join()).toContain("no invented proficiency");
  });
  it("accepts skills written as plain names", () => {
    const ok = structuredClone(profile);
    ok.skills[0].items = ["Python", { name: "C++" }];
    expect(validateProfile(ok)).toEqual([]);
  });
  it("validates projects", () => {
    expect(validateProject(good)).toEqual([]);
    expect(validateProject({ ...good, status: "weird" })).not.toEqual([]);
    expect(validateProject({ ...good, links: { github: "javascript:alert(1)" } })).not.toEqual([]);
    expect(validateProject({ ...good, stack: ["Python"] }).join()).toContain("not used");
    expect(validateProject({ ...good, skills: ["Python", "Git"] })).toEqual([]);
    expect(validateProject({ ...good, repo: "bad" })).not.toEqual([]);
  });
  it("adds live GitHub facts without touching hand-written text", () => {
    const p = applyLive({ ...good, skills: ["Git"] }, { pushed_at: "2026-02-03T10:00:00Z", stargazers_count: 3, forks_count: 1, archived: false, language: "Go", description: "generated text" });
    expect(p).toMatchObject({ summary: "S", skills: ["Git"], updated: "2026-02-03", stars: 3, forks: 1, status: "active" });
    expect(JSON.stringify(p)).not.toContain("Go");
    expect(JSON.stringify(p)).not.toContain("generated text");
  });
  it("marks archived repos as archived", () => expect(applyLive(good, { archived: true }).status).toBe("archived"));
  it("validates experience", () => {
    const ok = { id: "a", category: "c", role: "r", org: "o", period: "2025" };
    expect(validateExperience([ok])).toEqual([]);
    expect(validateExperience([ok, ok])).not.toEqual([]);
    expect(validateExperience([{ id: "b" }])).not.toEqual([]);
    expect(validateExperience(readYaml("content/experience.yml"))).toEqual([]);
  });
  it("ships a profile.skills that is not derived from repos (no stack or percent fields)", () => {
    expect(JSON.stringify(profile.skills)).not.toMatch(/percent|level|proficiency/);
  });
  it("validates posts", () => {
    const post = { slug: "x", title: "t", date: "2026-01-01", tags: ["a"], summary: "s", markdown: "word ".repeat(30) };
    expect(validatePost(post)).toEqual([]);
    expect(validatePost({ ...post, date: "Jan 1" })).not.toEqual([]);
  });
});

describe("markdown pipeline", () => {
  it("builds a table of contents with unique ids and escapes raw html", () => {
    const { html, toc } = renderMarkdown("## A\n\ntext\n\n## A\n\n<script>alert(1)</script>\n\n### B\n");
    expect(toc.map((t: { id: string }) => t.id)).toEqual(["a", "a-1", "b"]);
    expect(html).not.toContain("<script>");
  });
  it("blocks javascript: links", () => expect(renderMarkdown("[x](javascript:alert(1))").html).not.toContain("javascript:"));
  it("computes reading time and parses front matter", () => {
    expect(readingMinutes("word ".repeat(450))).toBe(2);
    expect(splitFrontMatter("---\ntitle: Hi\ntags: [a]\n---\nbody").data).toEqual({ title: "Hi", tags: ["a"] });
    expect(slugify("Hello, World!")).toBe("hello-world");
  });
});
