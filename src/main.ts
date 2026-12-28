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
import { renderAchievements } from "./sections/achievements";
import { renderContact } from "./sections/contact";
import { drawFallback } from "./brain/fallback";
import { mountAmbient, mountSectionAmbient } from "./lib/ambient";
import { fetchBrainData } from "./brain/data";
import { playIntro } from "./lib/intro";
import { mountRail } from "./lib/scrollbar";
import { mountStack, sectionTop } from "./lib/stack";
import { mountMobileTabs } from "./lib/mobile";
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
{ const r = $("#hero-resume") as HTMLAnchorElement; if (profile.resume) { r.href = profile.resume; r.hidden = false; } }
$("#year").textContent = String(new Date().getFullYear());
$("#hero-year").textContent = String(new Date().getFullYear());
$("#meta-loc").textContent = profile.location;
mountAmbient($<HTMLCanvasElement>("#ambient"), prefersReducedMotion());
const isPhone = matchMedia("(max-width: 960px)").matches;
if (!isPhone) mountSectionAmbient(prefersReducedMotion());   // phones do not show the per-section particles (hidden by CSS), so skip the work
renderAbout(profile);
renderSkills(profile, projects.projects);
renderProjects(projects);
renderExperience(experience, projects.projects, openCaseStudy);
renderEducation(profile);
renderAchievements(profile);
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
const hotspots = HOTSPOTS.filter((x) => { const el = document.getElementById(x.id); return !!el && !el.hidden; });
const hero = $("#home");
const stage = $("#brain-stage");
drawFallback($("#brain-fallback") as unknown as SVGElement);

function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
let startBrain: (() => void) | null = null;
if (hasWebGL()) {
  startBrain = () => {
    void import("./brain/brain")
      .then(async (m) => {
        const lite = innerWidth < 720 || (navigator.hardwareConcurrency ?? 8) <= 2;
        await m.mountBrain($<HTMLCanvasElement>("#brain-canvas"), stage, { reducedMotion: prefersReducedMotion(), lite, hotspots: innerWidth <= 960 ? [] : hotspots, overlay: $("#hs-layer") });
        stage.classList.add("ready");
        if (innerWidth > 960) hero.classList.add("has-hotspots");
      })
      .catch(() => stage.classList.add("failed"));
  };
} else stage.classList.add("failed");

/* ---------- custom scrollbar with a hover menu, the icon rail, and scroll effects ---------- */
const rails = [...document.querySelectorAll<HTMLElement>(".rl")];
mountStack();
const mobile = mountMobileTabs($("#mnav"));
const rail = mountRail($("#rail"), rails);
const secOf = (id: string) => (id === "github" ? "projects" : id);
function setActive(id: string): void {
  const s = secOf(id);
  for (const el of rails) { const on = el.dataset.sec === s; el.classList.toggle("on", on); if (on) el.setAttribute("aria-current", "true"); else el.removeAttribute("aria-current"); }
}
rail.onChange(setActive);
let ticking = false;
function onScroll(): void {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    document.documentElement.style.setProperty("--hp", String(Math.min(1, scrollY / Math.max(1, innerHeight * 0.9))));   // hero recedes as you scroll
  });
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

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
  const items = document.querySelectorAll<HTMLElement>("#home-view .section .wrap > *, .about-grid > *, .pcard, .tl2-item, .gh-block > *");
  items.forEach((el, i) => { el.classList.add("rv"); el.style.setProperty("--rd", String(i % 3)); });
  document.documentElement.classList.add("reveal-on");
  const rio = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
  items.forEach((el) => rio.observe(el));
}

/* ---------- section switching: sections are stacked, so jump to where a section starts when nothing is stuck ---------- */
function goTo(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  history.pushState(null, "", `#${id}`);
  if (mobile.active()) { mobile.show(id); return; }
  scrollTo({ top: Math.max(0, sectionTop(el) - (el.id === "github" ? 24 : 0)), behavior: prefersReducedMotion() ? "auto" : "smooth" });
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
    requestAnimationFrame(() => { if (mobile.active()) mobile.show(target?.id ?? "home"); else if (target) scrollTo(0, sectionTop(target)); });
  }
}
addEventListener("hashchange", route);
route();
document.documentElement.classList.add("js-ready");

/* ---------- start the opening together ----------
 * The curtain, the brain drawing, the name and the 3D brain all run from ONE starting moment, taken once the fonts and the
 * brain model are ready (or after 2.2s at most). That is why the name no longer appears late on a slow load. */
let began = false;
function begin(): void {
  if (began) return;
  began = true;
  document.documentElement.classList.remove("intro-wait");
  if (isPhone) {
    // phones: no curtain and no 1.3 MB model before first paint; the 3D brain starts once the page is idle
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (startBrain) { const go = startBrain; if (idle) idle(go, { timeout: 2500 }); else window.setTimeout(go, 1200); }
    return;
  }
  if (!prefersReducedMotion()) playIntro($<HTMLCanvasElement>("#intro-canvas"));
  if (startBrain) window.setTimeout(startBrain, prefersReducedMotion() ? 0 : 1700);   // the 3D brain assembles as the curtain lifts
}
if (prefersReducedMotion() || isPhone) begin();
else {
  const ready = Promise.all([document.fonts ? document.fonts.ready : Promise.resolve(), fetchBrainData().catch(() => null)]);
  void Promise.race([ready, new Promise((r) => window.setTimeout(r, 1500))]).then(begin);
}
