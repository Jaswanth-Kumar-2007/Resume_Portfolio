import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import YAML from "yaml";
import { applyProfileUpdate } from "../scripts/apply-profile-update.mjs";
import { buildPost } from "../scripts/add-blog-post.mjs";
import { validateProfile } from "../scripts/schema.mjs";

const load = () => YAML.parseDocument(readFileSync("content/profile.yml", "utf8"));
const none = { cgpa: "", resume: "", skillGroup: "", skillsAdd: "", skillsRemove: "" };

describe("Update Profile inputs", () => {
  it("blank inputs change nothing", () => {
    const doc = load();
    expect(applyProfileUpdate(doc, none)).toEqual([]);
    expect(doc.toJS()).toEqual(load().toJS());
  });
  it("sets the CGPA on the college entry, keeps comments and stays valid", () => {
    const doc = load();
    expect(applyProfileUpdate(doc, { ...none, cgpa: "8.7" })).toEqual(["CGPA: 8.7 / 10"]);
    const js = doc.toJS();
    expect(js.education[0].cgpa).toBe("8.7 / 10");
    expect(validateProfile(js)).toEqual([]);
    expect(String(doc)).toContain("# Edit this file to change the portfolio");
  });
  it("rejects a bad CGPA, resume link or oversized skill", () => {
    expect(() => applyProfileUpdate(load(), { ...none, cgpa: "great" })).toThrow(/cgpa/);
    expect(() => applyProfileUpdate(load(), { ...none, resume: "javascript:alert(1)" })).toThrow(/resume/);
    expect(() => applyProfileUpdate(load(), { ...none, skillGroup: "Languages", skillsAdd: "x".repeat(60) })).toThrow(/too long/);
  });
  it("accepts an https resume link and refuses a local file name", () => {
    const doc = load();
    applyProfileUpdate(doc, { ...none, resume: "https://example.com/cv.pdf" });
    expect(doc.toJS().resume).toBe("https://example.com/cv.pdf");
    expect(() => applyProfileUpdate(load(), { ...none, resume: "Assets/cv.pdf" })).toThrow(/resume/);
  });
  it("adds skills to an existing group once, creates a new group, and removes skills", () => {
    const doc = load();
    applyProfileUpdate(doc, { ...none, skillGroup: "languages", skillsAdd: "Rust, python" });
    applyProfileUpdate(doc, { ...none, skillGroup: "Databases", skillsAdd: "Redis" });
    applyProfileUpdate(doc, { ...none, skillGroup: "Front end", skillsRemove: "Vite" });
    const skills = doc.toJS().skills;
    expect(skills.find((g: { id: string }) => g.id === "languages").items.filter((x: string) => x.toLowerCase() === "python")).toHaveLength(1);
    expect(skills.find((g: { id: string }) => g.id === "languages").items).toContain("Rust");
    expect(skills.find((g: { id: string }) => g.id === "databases").items).toEqual(["Redis"]);
    expect(skills.find((g: { id: string }) => g.id === "frontend").items).not.toContain("Vite");
    expect(validateProfile(doc.toJS())).toEqual([]);
  });
});

describe("Update Blog inputs", () => {
  const body = "Gradient descent nudges every weight a little in the direction that lowers the loss.\\n\\nRepeat that many times and the network learns.";
  it("builds a valid post file", () => {
    const { slug, text } = buildPost({ title: "How gradient descent works", tags: "Machine Learning, Basics", summary: "A short tour.", body }, "2026-12-27");
    expect(slug).toBe("how-gradient-descent-works");
    expect(text).toContain("date: 2026-12-27");
    expect(text).toContain("tags: [machine-learning, basics]");
    expect(text).toContain("\n\nRepeat that many times");
  });
  it("rejects a post with no tags or a tiny body", () => {
    expect(() => buildPost({ title: "T", tags: "", summary: "s", body })).toThrow(/tags/);
    expect(() => buildPost({ title: "T", tags: "a", summary: "s", body: "short" })).toThrow(/too short/);
  });
});
