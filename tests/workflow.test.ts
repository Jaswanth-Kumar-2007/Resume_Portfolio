import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import YAML from "yaml";

const load = (f: string) => YAML.parse(readFileSync(`.github/workflows/${f}`, "utf8"));

describe("Update Portfolio workflow", () => {
  const wf = load("update-portfolio.yml");
  const text = readFileSync(".github/workflows/update-portfolio.yml", "utf8");
  it("is named exactly 'Update Portfolio'", () => expect(wf.name).toBe("Update Portfolio"));
  it("triggers only on workflow_dispatch (no schedule, no push)", () => {
    expect(Object.keys(wf.on)).toEqual(["workflow_dispatch"]);
    expect(text).not.toMatch(/^\s*(schedule|push|pull_request):/m);
  });
  it("runs the required steps in order", () => {
    const names: string[] = wf.jobs.update.steps.map((s: { name?: string; uses?: string }) => s.name ?? s.uses);
    const idx = (re: RegExp) => names.findIndex((n) => re.test(n));
    const order = [/Fetch live project status/, /Validate profile/, /Tests/, /Production build/, /Deploy to Vercel/].map(idx);
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("does not echo secrets", () => expect(text).not.toMatch(/echo[^\n]*secrets\./));
});

describe("workflow set", () => {
  it("is the only workflow", () => expect(readdirSync(".github/workflows")).toEqual(["update-portfolio.yml"]));
  it("offers a scope choice covering projects and experience", () => {
    const wf = load("update-portfolio.yml");
    expect(wf.on.workflow_dispatch.inputs.scope.options.map((o: string) => o.split(" ")[0])).toEqual(["all", "projects", "experience"]);
  });
});
