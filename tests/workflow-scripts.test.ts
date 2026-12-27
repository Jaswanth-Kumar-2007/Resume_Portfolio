import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import YAML from "yaml";
import { validateProfile, validatePost } from "../scripts/schema.mjs";
import { splitFrontMatter } from "../scripts/lib.mjs";

// Runs the real scripts the workflows call, as separate processes, with the exact example values used in instruction.md.
let dir = "";
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "portfolio-")); cpSync("content/profile.yml", join(dir, "profile.yml")); mkdirSync(join(dir, "blog")); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const run = (script: string, env: Record<string, string>) => execFileSync(process.execPath, [script], { env: { ...process.env, ...env }, encoding: "utf8" });

describe("Update Profile script, instruction.md example", () => {
  it("applies CGPA, resume link and skills to profile.yml", () => {
    const out = run("scripts/apply-profile-update.mjs", { PROFILE_FILE: join(dir, "profile.yml"), CGPA: "9.1", RESUME: "https://example.com/Jaswanth_Kumar_Resume.pdf", SKILL_GROUP: "Languages", SKILLS_ADD: "Rust, Go", SKILLS_REMOVE: "" });
    expect(out).toContain("CGPA: 9.1 / 10");
    const prof = YAML.parse(readFileSync(join(dir, "profile.yml"), "utf8"));
    expect(prof.education[0].cgpa).toBe("9.1 / 10");
    expect(prof.resume).toBe("https://example.com/Jaswanth_Kumar_Resume.pdf");
    expect(prof.skills.find((g: { id: string }) => g.id === "languages").items).toEqual(expect.arrayContaining(["Rust", "Go"]));
    expect(validateProfile(prof)).toEqual([]);
  });
  it("exits non-zero with a clear message on bad input", () => {
    expect(() => execFileSync(process.execPath, ["scripts/apply-profile-update.mjs"], { env: { ...process.env, PROFILE_FILE: join(dir, "profile.yml"), CGPA: "great" }, stdio: "pipe" })).toThrow();
  });
});

describe("Update Blog script, instruction.md example", () => {
  const post = { POST_TITLE: "How gradient descent works", POST_SUMMARY: "A short tour of how a network lowers its loss.", POST_TAGS: "machine-learning, basics", POST_BODY: "Gradient descent nudges every weight a little in the direction that lowers the loss.\\n\\nRepeat that many times and the network learns.", POST_SLUG: "", POST_DATE: "2026-12-27" };
  it("writes a valid post file", () => {
    const out = run("scripts/add-blog-post.mjs", { BLOG_DIR: join(dir, "blog"), ...post });
    expect(out).toContain("how-gradient-descent-works.md");
    const files = readdirSync(join(dir, "blog"));
    expect(files).toEqual(["how-gradient-descent-works.md"]);
    const { data, body } = splitFrontMatter(readFileSync(join(dir, "blog", files[0]!), "utf8"));
    expect(validatePost({ slug: "x", title: data.title, date: String(data.date instanceof Date ? data.date.toISOString().slice(0, 10) : data.date), tags: data.tags, summary: data.summary, markdown: body })).toEqual([]);
  });
  it("refuses to overwrite an existing post, and does nothing without a title", () => {
    expect(() => execFileSync(process.execPath, ["scripts/add-blog-post.mjs"], { env: { ...process.env, BLOG_DIR: join(dir, "blog"), ...post }, stdio: "pipe" })).toThrow();
    expect(run("scripts/add-blog-post.mjs", { BLOG_DIR: join(dir, "blog"), POST_TITLE: "" })).toContain("No title given");
  });
});
