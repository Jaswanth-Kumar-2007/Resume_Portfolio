// "Update Portfolio" step for experience: import your LinkedIn positions.
// LinkedIn has no public API for profiles, and scraping it breaks its terms, so this reads LinkedIn's own data export:
//   LinkedIn -> Settings & Privacy -> Data privacy -> Get a copy of your data -> choose "Positions" -> download,
//   then put Positions.csv at content/linkedin/Positions.csv and commit it.
// Output: content/linkedin.generated.json (merged into Experience by the content build).
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { p, parseCsv, positionsToExperience } from "./lib.mjs";
import { validateExperience } from "./schema.mjs";

const SRC = p("content", "linkedin", "Positions.csv");
const OUT = process.env.PORTFOLIO_LINKEDIN_OUT || p("content", "linkedin.generated.json");

if (!existsSync(SRC)) {
  console.log("No content/linkedin/Positions.csv found, so LinkedIn experience was left unchanged.");
  console.log("To import it: export your data from LinkedIn (Positions), add the file at that path and run this again.");
} else {
  try {
    const items = positionsToExperience(parseCsv(readFileSync(SRC, "utf8")));
    const bad = validateExperience(items);
    if (bad.length) throw new Error("Invalid imported entries:\n - " + bad.join("\n - "));
    const tmp = OUT + ".tmp";
    writeFileSync(tmp, JSON.stringify(items, null, 2) + "\n");
    renameSync(tmp, OUT);
    console.log(`Imported ${items.length} LinkedIn position(s) into ${OUT}`);
  } catch (e) {
    if (existsSync(OUT + ".tmp")) rmSync(OUT + ".tmp");
    console.error(`LinkedIn import failed: ${e.message}\nThe previous file (if any) was kept.`);
    process.exitCode = 1;
  }
}
