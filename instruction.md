# How to update the site from GitHub Actions

There are two workflows. Both are **manual**: open your repository on GitHub → **Actions** → choose the workflow in the left list → **Run workflow**, fill in the form, press the green button. Fields you leave empty change nothing.

Before the first run, add these under **Settings → Secrets and variables → Actions → New repository secret** (see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for how to get them):

| Secret | Needed for |
| --- | --- |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | deploying (the `deploy` box is ticked by default) |
| `PORTFOLIO_GH_TOKEN` | the GitHub contribution calendar (only when refreshing projects) |

---

## 1. Update Blog

Publishes your blog. Use it to add a post, or leave the form empty to republish the posts already in `content/blog`.

**Example: add a post**

| Field | Value |
| --- | --- |
| title | `How gradient descent works` |
| summary | `A short tour of how a network lowers its loss.` |
| tags | `machine-learning, basics` |
| body | `Gradient descent nudges every weight a little in the direction that lowers the loss.\n\nRepeat that many times and the network learns.` |
| slug | *(leave empty: it becomes `how-gradient-descent-works`)* |
| deploy | ticked |

Type `\n` wherever you want a line break (the field is one line). The body must be at least 80 characters, and tags and summary are required. Markdown works: `## Heading`, `- list item`, `**bold**`.

**What happens:** the workflow writes `content/blog/how-gradient-descent-works.md`, validates all content, runs the tests, builds the site, commits the new file to your repository and deploys. The post then appears under **Writing**.

It stops with a clear error, and changes nothing, if the title is missing a summary or tags, the body is too short, or a post with that name already exists (pick another title or slug).

---

## 2. Update Profile

Changes details in `content/profile.yml` without editing files, and can refresh projects and experience.

**Example: set your CGPA, change the resume link and add skills**

| Field | Value |
| --- | --- |
| cgpa | `8.97` *(shown as `8.97 / 10`; `9.1 / 10` also works)* |
| resume | `https://example.com/Jaswanth_Kumar_Resume.pdf` *(or `Assets/Jaswanth_Kumar_Resume.pdf` for a file in `public/Assets`)* |
| skill_group | `Languages` *(a name that does not exist creates a new group)* |
| skills_add | `Rust, Go` |
| skills_remove | *(empty)* |
| refresh | `nothing` |
| deploy | ticked |

**Refresh choices**
- `projects`: re-reads live GitHub data for the repositories in `content/projects.yml` (last push, stars, contribution calendar).
- `experience`: imports `content/linkedin/Positions.csv` if you uploaded one (LinkedIn → Settings & Privacy → Data privacy → Get a copy of your data → Positions).
- `both`: does both. `nothing`: only the fields above.

The project and experience **text** is yours: edit `content/projects.yml` and `content/experience.yml` and commit them; the refresh only adds the live facts around them.

**What happens:** the values go to `scripts/apply-profile-update.mjs`, which validates them (a CGPA like `8.5` or `8.5 / 10`, a resume link that is `https://…` or `Assets/<file>.pdf`, skill names under 40 characters), edits `profile.yml` and keeps its comments. Then the workflow refreshes what you chose, validates, tests, builds, commits the changed files and deploys.

---

## Check that it works (no GitHub needed)

The workflows only call two scripts. Run the same example values locally, on a throw-away copy, to see them work. In a terminal in the project folder:

```bash
# macOS / Linux / Git Bash
cp content/profile.yml /tmp/profile-test.yml
PROFILE_FILE=/tmp/profile-test.yml CGPA=8.97 RESUME=https://example.com/cv.pdf \
  SKILL_GROUP=Languages SKILLS_ADD="Rust, Go" node scripts/apply-profile-update.mjs
# prints: - CGPA: 8.97 / 10 ... and edits only the copy

mkdir -p /tmp/blog-test
BLOG_DIR=/tmp/blog-test POST_TITLE="How gradient descent works" POST_SUMMARY="A short tour." \
  POST_TAGS="machine-learning, basics" \
  POST_BODY="Gradient descent nudges every weight a little in the direction that lowers the loss.\n\nRepeat that many times and the network learns." \
  node scripts/add-blog-post.mjs
# prints: Added /tmp/blog-test/how-gradient-descent-works.md
```

(`PROFILE_FILE` and `BLOG_DIR` are only for dry runs; in the workflows the real files are used.) The same examples run automatically in `npm test` (`tests/workflow-scripts.test.ts`, `tests/updates.test.ts`, `tests/workflow.test.ts`), so `npm run check` fails if either workflow's scripts or step order break.

## If a run fails
Open the run, click the red step and read the message: it says which field is wrong. A missing-secret error names the secret. Fix it and use **Re-run all jobs** (or run the workflow again).
