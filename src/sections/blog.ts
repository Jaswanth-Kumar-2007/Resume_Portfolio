import { $, formatDate, h } from "../lib/dom";
import { filterPosts, uniqueTags } from "../lib/filters";
import type { Post } from "../types";

export function renderBlogList(posts: Post[]): void {
  const root = $("#writing-root");
  if (posts.length === 0) { root.replaceChildren(h("p", { class: "empty" }, "No posts yet.")); return; }
  const search = h("input", { type: "search", placeholder: "Search posts", "aria-label": "Search posts", autocomplete: "off" });
  const tagBar = h("div", { class: "tagbar", role: "group", "aria-label": "Filter by tag" });
  const list = h("ul", { class: "posts" });
  const empty = h("p", { class: "empty", hidden: true }, "No posts match your search.");
  let tag = "all";

  const apply = () => {
    const rows = filterPosts(posts, { query: search.value, tag });
    list.replaceChildren(...rows.map((p) => h("li", { class: "post-card" },
      h("p", { class: "post-meta" }, h("span", { class: "post-cat" }, p.tags[0] ?? "note"), ` · ${formatDate(p.date)} · ${p.minutes} min read`),
      h("h3", {}, h("a", { href: `#/writing/${p.slug}` }, p.title)),
      h("p", {}, p.summary),
      h("ul", { class: "chips" }, ...p.tags.map((t) => h("li", { class: "chip" }, t))))));
    empty.hidden = rows.length > 0;
  };
  const tagButtons = ["all", ...uniqueTags(posts)].map((t) => {
    const b = h("button", { type: "button", class: "tag", "aria-pressed": String(t === "all") }, t === "all" ? "All" : t);
    b.addEventListener("click", () => { tag = t; tagButtons.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply(); });
    return b;
  });
  tagBar.append(...tagButtons);
  search.addEventListener("input", apply);
  root.replaceChildren(h("div", { class: "toolbar" }, search), tagBar, list, empty);
  apply();
}

export function renderPost(view: HTMLElement, post: Post | undefined, all: Post[] = []): void {
  if (!post) {
  view.replaceChildren(h("div", { class: "wrap post-wrap" }, h("a", { class: "back", href: "#writing" }, "← Back to writing"), h("h1", {}, "Post not found"), h("p", {}, "That post does not exist or was removed.")));
    return;
  }
  const body = h("div", { class: "prose post-body" });
  body.innerHTML = post.html; // built from the author's own Markdown at build time; raw HTML is escaped there
  const toc = post.toc.length ? h("nav", { class: "toc", "aria-label": "Table of contents" }, h("p", { class: "toc-title" }, "On this page"), h("ol", {}, ...post.toc.map((t) => h("li", { class: `d${t.depth}` }, h("a", { href: `#/writing/${post.slug}`, "data-toc": t.id }, t.text))))) : null;
  toc?.querySelectorAll<HTMLAnchorElement>("a[data-toc]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById(a.dataset.toc!)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));
  const related = all.filter((x) => x.slug !== post.slug).map((x) => ({ x, shared: x.tags.filter((t) => post.tags.includes(t)).length })).sort((a, b) => b.shared - a.shared || b.x.date.localeCompare(a.x.date)).slice(0, 2).map((r) => r.x);
  const relatedBlock = related.length ? h("aside", { class: "related", "aria-label": "Related articles" }, h("h2", {}, "Keep reading"),
    h("ul", { class: "posts" }, ...related.map((r) => h("li", { class: "post-card" }, h("p", { class: "post-meta" }, h("span", { class: "post-cat" }, r.tags[0] ?? "note"), ` · ${r.minutes} min read`), h("h3", {}, h("a", { href: `#/writing/${r.slug}` }, r.title)), h("p", {}, r.summary))))) : null;
  view.replaceChildren(h("div", { class: "wrap post-wrap" },
    h("a", { class: "back", href: "#writing" }, "← Back to writing"),
    h("p", { class: "post-meta" }, h("span", { class: "post-cat" }, post.tags[0] ?? "note"), ` · ${formatDate(post.date)} · ${post.minutes} min read`),
    h("h1", {}, post.title),
    h("ul", { class: "chips" }, ...post.tags.map((t) => h("li", { class: "chip" }, t))),
    h("p", { class: "lede post-lede" }, post.summary),
    h("div", { class: "post-grid" }, body, toc),
    ...(relatedBlock ? [relatedBlock] : [])));
  document.title = `${post.title} — Jaswanth Kumar`;
}
