import type { Post, Project } from "../types";

export interface ProjectQuery { query?: string; status?: string; tag?: string; featuredOnly?: boolean }
export type ProjectSort = "featured" | "recent" | "stars" | "title";

const norm = (s: string) => s.toLowerCase().normalize("NFKD");

export function filterProjects(list: Project[], q: ProjectQuery): Project[] {
  const needle = norm(q.query?.trim() ?? "");
  return list.filter((p) => {
    if (q.featuredOnly && !p.featured) return false;
    if (q.status && q.status !== "all" && p.status !== q.status) return false;
    if (q.tag && q.tag !== "all" && !(p.tags ?? []).includes(q.tag)) return false;
    if (!needle) return true;
    return norm([p.title, p.summary, (p.skills ?? []).join(" "), (p.tags ?? []).join(" ")].join(" ")).includes(needle);
  });
}

export function sortProjects(list: Project[], by: ProjectSort): Project[] {
  const copy = [...list];
  const cmpTitle = (a: Project, b: Project) => a.title.localeCompare(b.title);
  switch (by) {
    case "title": return copy.sort(cmpTitle);
    case "stars": return copy.sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || cmpTitle(a, b));
    case "recent": return copy.sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? "") || cmpTitle(a, b));
    default: return copy.sort((a, b) => Number(b.featured) - Number(a.featured) || (b.updated ?? "").localeCompare(a.updated ?? "") || cmpTitle(a, b));
  }
}

export const uniqueTags = (list: { tags?: string[] }[]): string[] => [...new Set(list.flatMap((x) => x.tags ?? []))].sort();

export function filterPosts(posts: Post[], q: { query?: string; tag?: string }): Post[] {
  const needle = norm(q.query?.trim() ?? "");
  return posts.filter((p) => {
    if (q.tag && q.tag !== "all" && !p.tags.includes(q.tag)) return false;
    if (!needle) return true;
    const text = norm(`${p.title} ${p.summary} ${p.tags.join(" ")} ${p.html.replace(/<[^>]+>/g, " ")}`);
    return needle.split(/\s+/).every((w) => text.includes(w));
  });
}
