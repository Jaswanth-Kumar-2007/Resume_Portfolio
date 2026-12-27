import { describe, expect, it } from "vitest";
import { filterPosts, filterProjects, sortProjects, uniqueTags } from "../src/lib/filters";
import type { Post, Project } from "../src/types";

const mk = (o: Partial<Project>): Project => ({ repo: "o/x", title: "X", summary: "s", status: "active", featured: false, ...o });
const list = [
  mk({ title: "Alpha", featured: false, updated: "2026-01", tags: ["ml"], stars: 5 }),
  mk({ title: "Beta", featured: true, updated: "2025-05", tags: ["web"], status: "completed", skills: ["TypeScript"] }),
  mk({ title: "Gamma", featured: true, updated: "2026-03", tags: ["ml", "web"], stars: 9 }),
];

describe("projects", () => {
  it("filters by text, status, tag and featured", () => {
    expect(filterProjects(list, { query: "typescript" }).map((p) => p.title)).toEqual(["Beta"]);
    expect(filterProjects(list, { status: "completed" })).toHaveLength(1);
    expect(filterProjects(list, { tag: "ml" })).toHaveLength(2);
    expect(filterProjects(list, { featuredOnly: true })).toHaveLength(2);
    expect(filterProjects(list, { tag: "all", status: "all" })).toHaveLength(3);
  });
  it("sorts", () => {
    expect(sortProjects(list, "featured").map((p) => p.title)).toEqual(["Gamma", "Beta", "Alpha"]);
    expect(sortProjects(list, "recent").map((p) => p.title)).toEqual(["Gamma", "Alpha", "Beta"]);
    expect(sortProjects(list, "stars")[0]!.title).toBe("Gamma");
    expect(sortProjects(list, "title")[0]!.title).toBe("Alpha");
  });
  it("does not mutate input", () => {
    const copy = [...list];
    sortProjects(list, "title");
    expect(list).toEqual(copy);
  });
  it("collects unique tags", () => expect(uniqueTags(list)).toEqual(["ml", "web"]));
});

describe("posts", () => {
  const posts: Post[] = [
    { slug: "a", title: "Neural nets", date: "2026-01-01", tags: ["dl"], summary: "learning", minutes: 2, toc: [], html: "<p>backpropagation chain rule</p>" },
    { slug: "b", title: "Forests", date: "2026-01-02", tags: ["ml"], summary: "trees", minutes: 1, toc: [], html: "<p>bootstrap</p>" },
  ];
  it("searches title, tags and body", () => {
    expect(filterPosts(posts, { query: "chain rule" }).map((p) => p.slug)).toEqual(["a"]);
    expect(filterPosts(posts, { query: "ML" }).map((p) => p.slug)).toEqual(["b"]);
    expect(filterPosts(posts, { tag: "dl" })).toHaveLength(1);
    expect(filterPosts(posts, { query: "zzz" })).toHaveLength(0);
  });
});
