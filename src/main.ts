import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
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
import { openCaseStudy, renderProjects } from "./sections/projects";
import { renderExperience } from "./sections/experience";
import { renderEducation } from "./sections/education";
import { renderBlogList, renderPost } from "./sections/blog";
import { renderGithub } from "./sections/github";
import { renderContact } from "./sections/contact";
import { drawFallback } from "./brain/fallback";
import type { HotspotDef } from "./brain/brain";

const profile = profileJson as unknown as Profile;
const projects = projectsJson as unknown as ProjectsData;
const posts = blogJson as unknown as Post[];
const experience = experienceJson as unknown as Experience[];
const github = githubJson as unknown as GithubSnapshot | null;

/* ---------- content ---------- */
$("#hero-role").textContent = profile.headline;
$("#hero-lede").textContent = profile.positioning;
($("#hero-github") as HTMLAnchorElement).href = profile.links.github;
($("#hero-resume") as HTMLAnchorElement).href = `/${profile.resume}`;
$("#year").textContent = String(new Date().getFullYear());
$("#hero-year").textContent = String(new Date().getFullYear());
$("#meta-loc").textContent = profile.location;
($("#tb-github") as HTMLAnchorElement).href = profile.links.github;
($("#tb-linkedin") as HTMLAnchorElement).href = profile.links.linkedin;
($("#tb-cv") as HTMLAnchorElement).href = `/${profile.resume}`;
const mail = $("#tb-email") as HTMLAnchorElement;
if (profile.links.email) mail.href = `mailto:${profile.links.email}`; else mail.href = "#contact";
renderAbout(profile);
renderSkills(profile, projects.projects);
renderProjects(projects);
renderExperience(experience, projects.projects, openCaseStudy);
renderEducation(profile);
renderBlogList(posts);
renderContact(profile);

/* ---------- brain hotspots are the navigation ----------
 * Targets are points on the cortex (x lateral, y up, z front) where each section "lives". */
const HOTSPOTS: HotspotDef[] = [
  { id: "about", label: "About", href: "#about", target: [0.6, 0.2, 1.15] },
  { id: "skills", label: "Skills", href: "#skills", target: [0.5, 0.78, 0.3] },
  { id: "contact", label: "Contact", href: "#contact", target: [0.45, 0.6, -0.8] },
  { id: "writing", label: "Writing", href: "#writing", target: [0.85, -0.12, 0.85] },
  { id: "projects", label: "Projects", href: "#projects", target: [0.95, -0.4, 0.1] },
  { id: "experience", label: "Experience", href: "#experience", target: [0.6, 0.05, -1.15] },
  { id: "education", label: "Education", href: "#education", target: [0.7, -0.45, -1.0] },
  { id: "github", label: "GitHub", href: "#github", target: [0.9, 0.5, 0.8] },
];
const hero = $("#home");
const stage = $("#brain-stage");
drawFallback($("#brain-fallback") as unknown as SVGElement);

function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
if (hasWebGL()) {
  const start = () => {
    void import("./brain/brain")
      .then((m) => {
        const lite = innerWidth < 720 || (navigator.hardwareConcurrency ?? 8) <= 2;
        m.mountBrain($<HTMLCanvasElement>("#brain-canvas"), stage, { reducedMotion: prefersReducedMotion(), lite, hotspots: HOTSPOTS, overlay: $("#hs-layer") });
        stage.classList.add("ready");
        hero.classList.add("has-hotspots");
      })
      .catch(() => stage.classList.add("failed"));
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1200 }); else setTimeout(start, 200);
} else stage.classList.add("failed");

/* ---------- header pill, right-edge rail and scroll cue follow the section in view ---------- */
const pills = [...document.querySelectorAll<HTMLElement>(".pn")], rails = [...document.querySelectorAll<HTMLElement>(".rl")];
const railFill = $("#rail-fill");
const secOf = (id: string) => (id === "github" ? "projects" : id);
function setActive(id: string): void {
  const s = secOf(id);
  for (const el of [...pills, ...rails]) { const on = el.dataset.sec === s; el.classList.toggle("on", on); if (on) el.setAttribute("aria-current", "true"); else el.removeAttribute("aria-current"); }
}
const sectionIo = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) setActive(en.target.id);
}, { rootMargin: "-45% 0px -50% 0px" });
document.querySelectorAll("#home-view > section").forEach((s) => sectionIo.observe(s));
setActive("home");
let ticking = false;
function onScroll(): void {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    railFill.style.setProperty("--p", String(Math.min(1, scrollY / max)));
    document.querySelectorAll(".corner").forEach((c) => c.classList.toggle("gone", scrollY > 80));
    document.body.classList.toggle("scrolled", scrollY > 40);
  });
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ---------- the role under the name alternates between the two halves of the headline ---------- */
{
  const roles = profile.headline.split("+").map((r) => r.trim()).filter(Boolean);
  const chip = $("#hero-role");
  if (roles.length > 1 && !prefersReducedMotion()) {
    let i = 0;
    chip.textContent = roles[0] as string;
    window.setInterval(() => {
      chip.classList.add("swap");
      window.setTimeout(() => { i = (i + 1) % roles.length; chip.textContent = roles[i] as string; chip.classList.remove("swap"); }, 320);
    }, 3200);
  }
}

/* ---------- lazy heavy parts ---------- */
const whenVisible = (el: Element, fn: () => void, margin = "200px") => {
  const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: margin });
  io.observe(el);
};
let stopGithub: (() => void) | null = null;
whenVisible($("#github"), () => { stopGithub = renderGithub(profile.github_user, github, projects.generatedAt); }, "300px");
addEventListener("pagehide", () => stopGithub?.());

const homeView = $("#home-view"), postView = $("#post-view");

/* ---------- opening animation: the name rises letter by letter ---------- */
{
  const title = $("#hero-title");
  const name = title.textContent ?? "";
  title.setAttribute("aria-label", name);
  let n = 0;
  title.replaceChildren(...name.split(" ").flatMap((word, wi) => {
    const w = document.createElement("span");
    w.className = "word"; w.setAttribute("aria-hidden", "true");
    for (const ch of word) { const c = document.createElement("span"); c.className = "ch"; c.style.setProperty("--c", String(n++)); c.textContent = ch; w.append(c); }
    return wi === 0 ? [w, document.createTextNode(" ")] : [w];
  }));
  title.classList.remove("reveal");
}

/* ---------- sections arrive as you scroll ---------- */
if (!prefersReducedMotion() && "IntersectionObserver" in window) {
  const items = document.querySelectorAll<HTMLElement>("#home-view .section .wrap > *, .about-grid > *, .pcard, .exp-item, .gh-block > *");
  items.forEach((el, i) => { el.classList.add("rv"); el.style.setProperty("--rd", String(i % 3)); });
  document.documentElement.classList.add("reveal-on");
  const rio = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
  items.forEach((el) => rio.observe(el));
}

/* ---------- section switching: a quick veil, then the section assembles ---------- */
const veil = $("#veil");
function goTo(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  history.pushState(null, "", `#${id}`);
  if (prefersReducedMotion()) { el.scrollIntoView(); return; }
  veil.classList.add("on");
  window.setTimeout(() => {
    const root = document.documentElement;
    root.style.scrollBehavior = "auto";
    el.scrollIntoView();
    root.style.scrollBehavior = "";
    const sec = el.closest("section") ?? el;
    sec.classList.remove("entered"); void sec.offsetWidth; sec.classList.add("entered");
    veil.classList.remove("on");
  }, 240);
}
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || homeView.hidden) return;
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  const href = a?.getAttribute("href") ?? "";
  if (!a || !/^#[\w-]+$/.test(href) || a.classList.contains("skip")) return;
  e.preventDefault();
  goTo(href.slice(1));
});

/* ---------- tiny router for article pages ---------- */
const baseTitle = document.title;
function route(): void {
  const m = /^#\/writing\/([\w-]+)$/.exec(location.hash);
  if (m) {
    homeView.hidden = true; postView.hidden = false;
    renderPost(postView, posts.find((p) => p.slug === m[1]), posts);
    scrollTo(0, 0); postView.focus({ preventScroll: true });
    document.body.classList.add("in-post");
  } else if (!postView.hidden) {
    postView.hidden = true; homeView.hidden = false; document.title = baseTitle; document.body.classList.remove("in-post");
    const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
    requestAnimationFrame(() => target?.scrollIntoView());
  }
}
addEventListener("hashchange", route);
route();
document.documentElement.classList.add("js-ready");
