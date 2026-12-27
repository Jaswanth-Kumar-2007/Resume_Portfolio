import { $, h } from "../lib/dom";
import { buildMailto, validateContact, type ContactValues } from "../lib/contact";
import type { Profile } from "../types";

const icon = (d: string) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "18"); s.setAttribute("height", "18"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); p.setAttribute("fill", "currentColor"); s.append(p); return s; };
const ICONS = {
  mail: "M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zm9 7.2L4.5 7v10h15V7L12 12.2z",
  github: "M12 2a10 10 0 00-3.16 19.49c.5.1.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.1-1.47-1.1-1.47-.9-.62.07-.6.07-.6 1 .07 1.52 1.02 1.52 1.02.9 1.52 2.34 1.08 2.9.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.1-4.55-4.93 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 015 0c1.9-1.29 2.74-1.02 2.74-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0012 2z",
  linkedin: "M4.98 3.5a2.5 2.5 0 11-.01 5 2.5 2.5 0 01.01-5zM3 9.75h4V21H3V9.75zm6.5 0h3.83v1.54h.05c.53-1 1.84-2.04 3.78-2.04 4.04 0 4.79 2.66 4.79 6.12V21h-4v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V21h-4V9.75z",
  instagram: "M7 2h10a5 5 0 015 5v10a5 5 0 01-5 5H7a5 5 0 01-5-5V7a5 5 0 015-5zm0 2a3 3 0 00-3 3v10a3 3 0 003 3h10a3 3 0 003-3V7a3 3 0 00-3-3H7zm5 3.5a4.5 4.5 0 110 9 4.5 4.5 0 010-9zm0 2a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM17.5 6a1 1 0 110 2 1 1 0 010-2z",
  file: "M6 2h8l6 6v14a1 1 0 01-1 1H6a1 1 0 01-1-1V3a1 1 0 011-1zm7 1.5V9h5.5L13 3.5z",
};

export function renderContact(p: Profile): void {
  const email = p.links.email;
  const link = (href: string, label: string, ic: string, ext = true) => h("a", { class: "contact-link", href, ...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {}) }, icon(ic), h("span", {}, label));
  const links = h("div", { class: "contact-links" },
    email ? link(`mailto:${email}`, email, ICONS.mail, false) : null,
    link(p.links.github, "GitHub", ICONS.github),
    link(p.links.linkedin, "LinkedIn", ICONS.linkedin),
    p.links.instagram ? link(p.links.instagram, "Instagram", ICONS.instagram) : null,
    p.resume ? h("a", { class: "contact-link", href: p.resume, target: "_blank", rel: "noopener noreferrer" }, icon(ICONS.file), h("span", {}, "Resume")) : null);

  let form: HTMLElement | null = null;
  if (email) {
    const field = (id: keyof ContactValues, label: string, el: HTMLElement) => h("div", { class: "field" }, h("label", { for: id }, label), el, h("p", { class: "err", id: `${id}-err`, role: "alert" }));
    const name = h("input", { id: "name", name: "name", type: "text", autocomplete: "name", required: true });
    const mail = h("input", { id: "email", name: "email", type: "email", autocomplete: "email", required: true });
    const msg = h("textarea", { id: "message", name: "message", rows: 5, required: true, maxlength: 2000 });
    const status = h("p", { class: "form-status", role: "status" });
    const copyMsg = h("button", { class: "btn btn-sm", type: "button" }, "Copy message");
    const copyAddr = h("button", { class: "btn btn-sm", type: "button" }, "Copy my email address");
    const copy = async (text: string, btn: HTMLElement) => {
      try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; } catch { btn.textContent = "Copy failed: select the text manually"; }
      setTimeout(() => { btn.textContent = btn === copyMsg ? "Copy message" : "Copy my email address"; }, 2500);
    };
    const fallback = h("div", { class: "form-fallback", hidden: true }, copyMsg, copyAddr);
    copyMsg.addEventListener("click", () => void copy(`${msg.value.trim()}\n\n— ${name.value.trim()} (${mail.value.trim()})`, copyMsg));
    copyAddr.addEventListener("click", () => void copy(email, copyAddr));
    const f = h("form", { class: "contact-form", novalidate: true }, field("name", "Your name", name), field("email", "Your email", mail), field("message", "Message", msg),
      h("button", { class: "btn btn-primary", type: "submit" }, "Open in my email app"), status, fallback,
      h("p", { class: "muted fine" }, "This form does not send anything itself. It checks your input, then opens your own email app with the message filled in. The message is only sent when you press Send there, and this site cannot tell whether you did."));
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const values: ContactValues = { name: name.value, email: mail.value, message: msg.value };
      const errs = validateContact(values);
      (["name", "email", "message"] as const).forEach((k) => {
        const input = $(`#${k}`, f);
        $(`#${k}-err`, f).textContent = errs[k] ?? "";
        input.setAttribute("aria-invalid", String(!!errs[k]));
        if (errs[k]) input.setAttribute("aria-describedby", `${k}-err`); else input.removeAttribute("aria-describedby");
      });
      const first = (["name", "email", "message"] as const).find((k) => errs[k]);
      if (first) { $(`#${first}`, f).focus(); status.textContent = ""; return; }
      status.textContent = "Opening your email app. Nothing has been sent yet: press Send there. If nothing opened, copy the message below.";
      status.classList.add("show");
      fallback.hidden = false;
      window.location.href = buildMailto(email, values);
    });
    form = f;
  }
  $("#contact-root").replaceChildren(h("div", { class: "contact-grid" }, h("div", {}, h("p", { class: "lede" }, "Open to internships, collaborations and conversations about machine learning and software."), links), form));
}
