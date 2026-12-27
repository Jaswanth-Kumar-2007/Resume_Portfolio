# How to update your site from GitHub (step by step)

You never need to edit code to change these things. You open GitHub, fill a small form, press a button, and about 3 minutes later the live site is updated.

There are **two buttons**:

| I want to... | Use this workflow |
| --- | --- |
| add a blog post | **Update Blog** |
| change my CGPA, resume link or skills, or refresh my projects and experience | **Update Profile** |

---

## Part 1. One-time setup (about 10 minutes, do it once)

### 1.1 Add 4 secrets
On GitHub open your repository, then **Settings → Secrets and variables → Actions → New repository secret**. Add each one below (name exactly as written, then paste the value).

| Secret name | What to paste | Where you get it |
| --- | --- | --- |
| `VERCEL_TOKEN` | your Vercel token | Vercel → Account Settings → Tokens |
| `VERCEL_ORG_ID` | the `team_...` ID | the file `.vercel/project.json` (`orgId`) |
| `VERCEL_PROJECT_ID` | the `prj_...` ID | the same file (`projectId`) |
| `PORTFOLIO_GH_TOKEN` | a GitHub token that can read your repositories | see 1.2 |

The same values are in your local `.env` file, so you can copy them from there. Never paste them anywhere else, and never commit `.env`.

### 1.2 Create the GitHub token (`PORTFOLIO_GH_TOKEN`)
GitHub → your profile picture → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.

- **Resource owner:** your account.
- **Expiration:** 1 year (set a reminder; an expired token only stops the contribution calendar from updating).
- **Repository access:** All repositories (or only the 10 listed in `content/projects.yml`).
- **Permissions:** nothing extra. "Metadata: Read-only" is added automatically.

Copy the token once and save it as the secret `PORTFOLIO_GH_TOKEN`.

### 1.3 Let the workflow save its changes
**Settings → Actions → General → Workflow permissions → Read and write permissions → Save.**
If you protect the `main` branch, allow `github-actions[bot]` to push to it.

---

## Part 2. Update Blog (add a post)

1. Repository → **Actions** tab → **Update Blog** (left list) → **Run workflow** (right side).
2. Fill the form (example below) and press the green **Run workflow** button.
3. Wait for the green tick. Your post is now under **Writing** on the site.

| Field | Example | Notes |
| --- | --- | --- |
| title | `How gradient descent works` | leave **everything** empty to just republish the existing posts |
| summary | `A short tour of how a network lowers its loss.` | required with a title; one sentence |
| tags | `machine-learning, basics` | required with a title; separate with commas |
| body | `Gradient descent nudges every weight a little in the direction that lowers the loss.\n\nRepeat that many times and the network learns.` | at least 80 characters. Type `\n` for a new line. Markdown works: `## Heading`, `- list`, `**bold**` |
| slug | *(empty)* | the page name; empty means it is made from the title |
| deploy | ticked | untick to save the post without publishing yet |

What it does: writes `content/blog/how-gradient-descent-works.md`, checks everything, builds the site, saves the file in your repository and deploys.

### Copy and paste (each box has a copy button)

**title**
```text
How gradient descent works
```
**summary**
```text
A short tour of how a network lowers its loss.
```
**tags**
```text
machine-learning, basics
```
**body**
```text
Gradient descent nudges every weight a little in the direction that lowers the loss.\n\nRepeat that many times and the network learns.
```
Leave **slug** empty and keep **deploy** ticked, then press **Run workflow**.

---

## Part 3. Update Profile

1. Repository → **Actions** → **Update Profile** → **Run workflow**.
2. Fill **only** what you want to change. Empty fields change nothing.
3. Press the green **Run workflow** button.

| Field | Example | What it does |
| --- | --- | --- |
| cgpa | `8.97` | shows as `8.97 / 10` in Education. `9.1 / 10` also works |
| resume | `https://drive.google.com/file/d/YOUR_FILE_ID/view` | your Google Drive share link (set sharing to "Anyone with the link"). Used by every Resume button. Empty = no Resume button on the site |
| skill_group | `Languages` | which group to change. A new name creates a new group |
| skills_add | `Rust, Go` | skills to add (commas) |
| skills_remove | `PHP` | skills to remove (commas) |
| refresh | `nothing` | see the next list |
| deploy | ticked | untick to save without publishing yet |

**refresh**
- `nothing`: only the fields above.
- `projects`: reads live GitHub data (last update, stars, contribution calendar) for your projects.
- `experience`: imports `content/linkedin/Positions.csv` if you uploaded LinkedIn's export.
- `both`: projects and experience.

Project and experience **text** is yours: edit `content/projects.yml` and `content/experience.yml` and commit; refresh only adds the live numbers around your text.

**Example run for a new semester:** cgpa `9.02`, refresh `projects`, everything else empty, deploy ticked.

### Copy and paste: new semester (update CGPA and refresh projects)

**cgpa**
```text
8.97
```
Set **refresh** to `projects`, leave the other fields empty, keep **deploy** ticked.

### Copy and paste: add skills

**skill_group**
```text
Languages
```
**skills_add**
```text
Rust, Go
```

### Copy and paste: change the resume link

**resume**
```text
https://drive.google.com/file/d/YOUR_FILE_ID/view
```
(paste your own Google Drive share link here)

### Copy and paste: remove a skill

**skill_group**
```text
Languages
```
**skills_remove**
```text
Go
```

---

## Part 4. How to know it worked
- The run shows a **green tick**, and the last lines of the run page (Summary) say `result: success`.
- A new commit by `github-actions[bot]` appears in the repository when something changed.
- Open https://kjk.runs-on.dev/ and refresh (Ctrl+F5).

## If something goes wrong
Open the run, click the step with the red cross and read the message.

| Message | Fix |
| --- | --- |
| `Repository secret ... is not set` | add that secret (Part 1.1) |
| `GraphQL HTTP 401` or `403` | the `PORTFOLIO_GH_TOKEN` is wrong or expired; create a new one (1.2) |
| `remote: Permission denied` / `403` when saving | set Read and write permissions (1.3) |
| `body must be at least 80 characters`, `summary is required`, ... | fix that field and run again |
| `a post with that name already exists` | use another title or slug |
| `CGPA must look like 8.5 or 8.5 / 10` | type just the number |
| build or tests fail | open the red step; it names the file. Nothing is saved or deployed when a step fails |

Safe to run again: a failed run changes nothing, and a run with nothing new simply does nothing.

---

## Test it on your own computer first (optional)
This runs the same scripts the buttons use, on throw-away copies, so nothing real changes. In a terminal in the project folder:

```bash
cp content/profile.yml /tmp/profile-test.yml
PROFILE_FILE=/tmp/profile-test.yml CGPA=8.97 RESUME=https://example.com/cv.pdf \
  SKILL_GROUP=Languages SKILLS_ADD="Rust, Go" node scripts/apply-profile-update.mjs

mkdir -p /tmp/blog-test
BLOG_DIR=/tmp/blog-test POST_TITLE="How gradient descent works" POST_SUMMARY="A short tour." \
  POST_TAGS="machine-learning, basics" \
  POST_BODY="Gradient descent nudges every weight a little in the direction that lowers the loss.\n\nRepeat that many times and the network learns." \
  node scripts/add-blog-post.mjs
```

The first command prints `CGPA: 8.97 / 10` and the second prints `Added /tmp/blog-test/how-gradient-descent-works.md`. `npm run check` also runs these examples and checks both workflows, so it fails if either one breaks.
