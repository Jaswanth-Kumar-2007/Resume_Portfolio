import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import YAML from "yaml";

const text = (f: string) => readFileSync(`.github/workflows/${f}`, "utf8");
const load = (f: string) => YAML.parse(text(f));
const stepNames = (wf: { jobs: Record<string, { steps: { name?: string; uses?: string }[] }> }) =>
  Object.values(wf.jobs)[0]!.steps.map((s) => s.name ?? s.uses ?? "");
const inOrder = (names: string[], res: RegExp[]) => {
  const idx = res.map((re) => names.findIndex((n) => re.test(n)));
  expect(idx.every((i) => i >= 0)).toBe(true);
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
};

describe.each([["update-blog.yml", "Update Blog"], ["update-profile.yml", "Update Profile"]])("%s", (file, name) => {
  const wf = load(file);
  it(`is named '${name}'`, () => expect(wf.name).toBe(name));
  it("triggers only on workflow_dispatch (no schedule, no push)", () => {
    expect(Object.keys(wf.on)).toEqual(["workflow_dispatch"]);
    expect(text(file)).not.toMatch(/^\s*(schedule|push|pull_request):/m);
  });
  it("does not echo secrets", () => expect(text(file)).not.toMatch(/echo[^\n]*secrets\./));
  it("never pastes form inputs into a shell command (they go through env)", () => {
    for (const s of Object.values(wf.jobs).flatMap((j) => (j as { steps: { run?: string }[] }).steps)) {
      if (s.run) expect(s.run).not.toMatch(/\$\{\{\s*inputs\.(title|summary|tags|body|slug|cgpa|resume|skill)/);
    }
  });
});

describe("Update Blog", () => {
  const wf = load("update-blog.yml");
  it("adds the post, validates, tests, builds, then deploys", () =>
    inOrder(stepNames(wf), [/Add the new post/, /Validate blog/, /Tests/, /Production build/, /Commit the new post/, /Deploy to Vercel/]));
  it("only ever commits content/blog", () => expect(text("update-blog.yml")).toMatch(/git add content\/blog\r?\n/));
});

describe("Update Profile", () => {
  const wf = load("update-profile.yml");
  it("takes cgpa, resume, skills and a refresh choice", () => {
    const i = wf.on.workflow_dispatch.inputs;
    expect(Object.keys(i)).toEqual(expect.arrayContaining(["cgpa", "resume", "skill_group", "skills_add", "skills_remove", "refresh", "deploy"]));
    expect(i.refresh.options.map((o: string) => o.split(" ")[0])).toEqual(["nothing", "projects", "experience", "both"]);
  });
  it("applies the profile, refreshes, validates, tests, builds, then deploys", () =>
    inOrder(stepNames(wf), [/Apply CGPA/, /Fetch live project status/, /Import LinkedIn/, /Validate profile/, /Tests/, /Production build/, /Deploy to Vercel/]));
});

describe("workflow set", () => {
  it("is exactly the blog and profile workflows", () => expect(readdirSync(".github/workflows").sort()).toEqual(["update-blog.yml", "update-profile.yml"]));
});
