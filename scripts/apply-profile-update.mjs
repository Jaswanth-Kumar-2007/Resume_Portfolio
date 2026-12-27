// Used by the "Update Profile" workflow. Applies the small edits you type into the workflow form to
// content/profile.yml (CGPA, resume link, skills) while keeping every comment in the file.
// Every value arrives through environment variables, is validated here, and blank inputs change nothing.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { p } from "./lib.mjs";
import { validateProfile } from "./schema.mjs";

const clean = (s) => String(s ?? "").trim();
const list = (s) => clean(s).split(",").map((x) => x.trim()).filter(Boolean);

/** @returns {string[]} human readable list of what changed */
export function applyProfileUpdate(doc, input) {
  const changed = [];
  const cgpa = clean(input.cgpa);
  if (cgpa) {
    if (!/^\d{1,2}(\.\d{1,3})?(\s*\/\s*\d{1,2}(\.\d{1,2})?)?$/.test(cgpa)) throw new Error(`cgpa "${cgpa}" must look like 8.5 or 8.5 / 10`);
    const edu = doc.get("education");
    const college = edu?.items?.find((x) => x.get("level") === "College") ?? edu?.items?.[0];
    if (!college) throw new Error("no education entry to attach the CGPA to");
    const value = /\//.test(cgpa) ? cgpa.replace(/\s*\/\s*/, " / ") : `${cgpa} / 10`;
    college.set("cgpa", value);
    changed.push(`CGPA: ${value}`);
  }

  const resume = clean(input.resume);
  if (resume) {
    if (!/^(https:\/\/[^\s]+|Assets\/[\w .-]+\.pdf)$/i.test(resume)) throw new Error(`resume "${resume}" must be an https:// link or Assets/<file>.pdf`);
    doc.set("resume", resume);
    changed.push(`Resume link: ${resume}`);
  }

  const group = clean(input.skillGroup);
  const add = list(input.skillsAdd), remove = list(input.skillsRemove);
  if (add.length || remove.length) {
    if (!group) throw new Error("skill_group is required when adding or removing skills");
    for (const s of [...add, ...remove]) if (s.length > 40) throw new Error(`skill "${s.slice(0, 20)}…" is too long`);
    const skills = doc.get("skills");
    const key = group.toLowerCase();
    let g = skills.items.find((x) => [x.get("id"), x.get("label")].some((v) => String(v).toLowerCase() === key));
    if (!g) {
      if (remove.length && !add.length) throw new Error(`no skill group named "${group}"`);
      const id = key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!id) throw new Error(`"${group}" is not a usable group name`);
      skills.add(doc.createNode({ id, label: group, items: [] }));
      g = skills.items[skills.items.length - 1];
      changed.push(`New skill group: ${group}`);
    }
    const items = g.get("items");
    const have = (name) => items.items.findIndex((x) => String(x.value ?? x).toLowerCase() === name.toLowerCase());
    for (const s of add) if (have(s) < 0) { items.add(doc.createNode(s)); changed.push(`Skill added to ${g.get("label")}: ${s}`); }
    for (const s of remove) { const i = have(s); if (i >= 0) { items.delete(i); changed.push(`Skill removed from ${g.get("label")}: ${s}`); } }
  }
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.env.PROFILE_FILE || p("content", "profile.yml");
  const doc = YAML.parseDocument(readFileSync(file, "utf8"));
  const changed = applyProfileUpdate(doc, {
    cgpa: process.env.CGPA, resume: process.env.RESUME, skillGroup: process.env.SKILL_GROUP,
    skillsAdd: process.env.SKILLS_ADD, skillsRemove: process.env.SKILLS_REMOVE,
  });
  const problems = validateProfile(doc.toJS());
  if (problems.length) throw new Error("profile.yml would be invalid:\n - " + problems.join("\n - "));
  if (!changed.length) console.log("Nothing to change in profile.yml (all profile inputs were blank).");
  else { writeFileSync(file, doc.toString({ lineWidth: 120 })); console.log(changed.map((c) => `- ${c}`).join("\n")); }
}
