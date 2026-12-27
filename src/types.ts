export interface Profile {
  name: string; headline: string; positioning: string; location: string; github_user: string; site_url: string; resume: string;
  links: { github: string; linkedin: string; instagram?: string; email?: string };
  about: { tagline?: string; paragraphs: string[]; facts?: { label: string; value: string }[]; interests: string[]; goals: string };
  education: { id: string; level: string; title: string; institution: string; period: string; detail: string; cgpa?: string | null; score?: string }[];
  skills: SkillGroup[]; achievements?: Achievement[];
}
export interface Achievement { id: string; title: string; medal?: string; rank?: string; event?: string; description: string; link?: string }
export interface SkillItem { name: string }
export interface SkillGroup { id: string; label: string; items: SkillItem[] }
export type ProjectStatus = "active" | "ongoing" | "completed" | "in-progress" | "archived" | "experimental";
export interface Project {
  repo: string; title: string; summary: string; status: ProjectStatus; featured: boolean; hidden?: boolean; skills?: string[]; tags?: string[];
  links?: { github?: string; live?: string; demo?: string; docs?: string }; updated?: string; case_study?: CaseStudy; stars?: number; forks?: number; archived?: boolean;
}
export interface CaseStudy {
  why?: string; problem?: string; how_it_works?: string; contribution?: string;
  features?: string[]; decisions?: string[]; challenges?: string[]; limitations?: string[]; future?: string[];
}
export interface ProjectsData { generatedAt: string | null; projects: Project[] }
export interface Post { slug: string; title: string; date: string; tags: string[]; summary: string; minutes: number; toc: { id: string; text: string; depth: number }[]; html: string }
export interface GithubSnapshot {
  user: string; followers: number; publicRepos: number; stars: number;
  contributions: { total: number; days: [string, number][] } | null;
}
export interface Experience { id: string; category: string; role: string; org: string; period?: string; location?: string; points?: string[]; project?: string }
