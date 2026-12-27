import { describe, expect, it } from "vitest";
import { parseCsv, positionsToExperience } from "../scripts/lib.mjs";
import { validateExperience, validateProject } from "../scripts/schema.mjs";
import { level, streaks } from "../src/sections/github";

const CSV = `Company Name,Title,Description,Location,Started On,Finished On
Acme Labs,"ML Intern","Built a ranking model.
- Cut latency by 30%
""Quoted"" text, with a comma",Remote,Jun 2025,Aug 2025
Beta,Developer,,Bhilai,Sep 2025,
`;

describe("LinkedIn Positions.csv import", () => {
  const rows = parseCsv(CSV);
  it("parses quoted fields, commas, doubled quotes and newlines", () => {
    expect(rows).toHaveLength(3);
    expect(rows[1]?.[2]).toContain('"Quoted" text, with a comma');
    expect(rows[1]?.[2]).toContain("\n");
  });
  it("maps rows to valid experience entries", () => {
    const e = positionsToExperience(rows);
    expect(validateExperience(e)).toEqual([]);
    expect(e[0]).toMatchObject({ category: "Work experience", role: "ML Intern", org: "Acme Labs", period: "Jun 2025 – Aug 2025", location: "Remote" });
    expect(e[0]?.points).toEqual(["Built a ranking model.", "Cut latency by 30%", '"Quoted" text, with a comma']);
    expect(e[1]?.period).toBe("Sep 2025 – present");
    expect(e[1]?.points).toBeUndefined();
  });
  it("gives duplicate positions distinct ids", () => {
    const e = positionsToExperience(parseCsv("Company Name,Title,Started On\nA,B,2024\nA,B,2025\n"));
    expect(new Set(e.map((x) => x.id)).size).toBe(2);
  });
  it("tolerates a preamble and rejects a file without the header", () => {
    expect(positionsToExperience(parseCsv("Notes:\nsomething\n\nCompany Name,Title\nX,Y\n"))).toHaveLength(1);
    expect(() => positionsToExperience(parseCsv("a,b\n1,2\n"))).toThrow(/header/);
  });
});

describe("GitHub activity helpers", () => {
  it("levels are 0 for none and 1–4 by relative activity", () => {
    expect(level(0, 10)).toBe(0);
    expect(level(1, 10)).toBe(1);
    expect(level(10, 10)).toBe(4);
    expect(level(5, 10)).toBe(2);
  });
  it("computes streaks, ignoring a quiet 'today'", () => {
    const d = (n: number[]): [string, number][] => n.map((v, i) => [`2026-01-${String(i + 1).padStart(2, "0")}`, v]);
    expect(streaks(d([1, 1, 0, 1, 1, 1, 0]))).toEqual({ longest: 3, current: 3 });
    expect(streaks(d([0, 0, 0]))).toEqual({ longest: 0, current: 0 });
    expect(streaks(d([2, 3, 4]))).toEqual({ longest: 3, current: 3 });
  });
});

describe("hidden projects", () => {
  const base = { repo: "o/n", title: "T", summary: "S", status: "active", featured: false };
  it("accepts a boolean and rejects other values", () => {
    expect(validateProject({ ...base, hidden: true }, "p")).toEqual([]);
    expect(validateProject({ ...base, hidden: "yes" }, "p")).not.toEqual([]);
  });
});
