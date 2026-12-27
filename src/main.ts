import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/instrument-serif";
import "./styles/main.css";

import profileJson from "./data/profile.generated.json";
import projectsJson from "./data/projects.generated.json";
import blogJson from "./data/blog.generated.json";
import experienceJson from "./data/experience.generated.json";
import githubJson from "./data/github.generated.json";
import type { Experience, GithubSnapshot, Post, Profile, ProjectsData } from "./types";
import { $, prefersReducedMotion } from "./lib/dom";
import { renderAbout } from "./sections/about";
import { renderSkills } from "./sections/skills";
import { renderProjects } from "./sections/projects";
import { renderExperience } from "./sections/experience";
import { renderEducation } from "./sections/education";
import { renderBlogList, renderPost } from "./sections/blog";
import { renderGithub } from "./sections/github";
import { renderContact } from "./sections/contact";
import { drawFallback } from "./brain/fallback";

const profile = profileJson as unknown as Profile;
const projects = projectsJson as unknown as ProjectsData;
const posts = blogJson as unknown as Post[];
const experience = experienceJson as unknown as Experience[];
const github = githubJson as unknown as GithubSnapshot | null;

/* ---------- static content ---------- */
$("#hero-lede").textContent = profile.positioning;
($("#hero-github") as HTMLAnchorElement).href = profile.links.github;
($("#hero-resume") as HTMLAnchorElement).href = `/${profile.resume}`;
$("#year").textContent = String(new Date().getFullYear());
renderAbout(profile);
renderSkills(profile);
renderProjects(projects);
renderExperience(experience);
renderEducation(profile);
renderBlogList(posts);
renderContact(profile);

/* ---------- navigation ---------- */
const nav = $("#nav"), toggle = $<HTMLButtonElement>("#nav-toggle"), links = $("#nav-links");
toggle.addEventListener("click", () => {
  const open = toggle.getAttribute("aria-expanded") !== "true";
  toggle.setAttribute("aria-expanded", String(open));
  links.classList.toggle("open", open);
});
links.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("a")) { links.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); } });
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 24), { passive: true });

const navLinks = [...links.querySelectorAll<HTMLAnchorElement>("a[href^='#']")];
const sectionIo = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${en.target.id}`));
}, { rootMargin: "-45% 0px -50% 0px" });
document.querySelectorAll("#home-view > section").forEach((s) => sectionIo.observe(s));

/* ---------- rotating role line (kept from the original site) ---------- */
const roles = ["Passionate developer", "Problem solver", "Lifelong learner"];
const rot = $("#rotator");
rot.textContent = ` · ${roles[0]}`;
if (!prefersReducedMotion()) {
  let i = 0;
  setInterval(() => { if (!document.hidden) { i = (i + 1) % roles.length; rot.textContent = ` · ${roles[i]}`; } }, 3500);
}

/* ---------- lazy heavy parts ---------- */
const whenVisible = (el: Element, fn: () => void, margin = "200px") => {
  const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: margin });
  io.observe(el);
};

// Neural lab: loaded when scrolled near
whenVisible($("#lab"), () => {
  void import("./nn/visualizer").then((m) => m.mountNeuralLab($("#lab-root")));
}, "400px");

// GitHub activity: fetched when scrolled near
let stopGithub: (() => void) | null = null;
whenVisible($("#github"), () => { stopGithub = renderGithub(profile.github_user, github, projects.projects, projects.generatedAt); }, "300px");
addEventListener("pagehide", () => stopGithub?.());

// 3D brain: dynamic import so three.js never blocks first paint
function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
const stage = $("#brain-stage");
drawFallback($("#brain-fallback") as unknown as SVGElement);
if (hasWebGL()) {
  const start = () => {
    void import("./brain/brain")
      .then((m) => {
        const lite = innerWidth < 720 || (navigator.hardwareConcurrency ?? 8) <= 2;
        m.mountBrain($<HTMLCanvasElement>("#brain-canvas"), stage, { reducedMotion: prefersReducedMotion(), lite });
        stage.classList.add("ready");
      })
      .catch(() => stage.classList.add("failed"));
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1200 }); else setTimeout(start, 200);
} else stage.classList.add("failed");

/* ---------- tiny router for blog posts ---------- */
const homeView = $("#home-view"), postView = $("#post-view");
const baseTitle = document.title;
function route(): void {
  const m = /^#\/writing\/([\w-]+)$/.exec(location.hash);
  if (m) {
    homeView.hidden = true; postView.hidden = false;
    renderPost(postView, posts.find((p) => p.slug === m[1]));
    scrollTo(0, 0); postView.focus({ preventScroll: true });
  } else if (!postView.hidden) {
    postView.hidden = true; homeView.hidden = false; document.title = baseTitle;
    const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
    requestAnimationFrame(() => target?.scrollIntoView());
  }
}
addEventListener("hashchange", route);
route();

document.documentElement.classList.add("js-ready");
