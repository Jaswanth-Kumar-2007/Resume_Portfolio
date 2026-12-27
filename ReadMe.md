# Portfolio

Vite + TypeScript site with a 3D brain that doubles as the navigation, a rotatable 3D skills map, project case studies, and a GitHub-style activity panel.

## Structure
- `content/profile.yml` – headline, About, education, skills (used / learning, no percentages), contact.
- `content/projects.yml` – projects and optional `case_study` text. Empty fields are not rendered. The six pinned repositories are listed first; `hidden: true` keeps a project out of the Projects section while its skills still show on the Skills map.
- `content/experience.yml` – experience entries; `project:` links open a case study.
- `content/blog/*.md` – articles.
- `content/live.generated.json` – last-good GitHub snapshot (repo status, contributions). **Commit this file.**
- `content/linkedin/Positions.csv` – optional LinkedIn export; imported into `content/linkedin.generated.json` (see below).
- `src/brain/` – 3D brain, hotspots, scatter and opening animation; `src/lib/graph3d.ts` – 3D skills layout; `src/sections/` – page sections.

There is no top header: touch a point on the brain, or use the icon rail at the right edge (a bottom bar on phones). The rail is also the scrollbar: its thumb slides between the section icons as you scroll and can be dragged.

## Commands
```
npm install
npm run dev              # builds content, starts Vite
npm run content:update   # fetches GitHub data using GITHUB_TOKEN from .env
npm run content:linkedin # imports content/linkedin/Positions.csv (if present)
npm run check            # lint + typecheck + tests + production build
```

## Update workflows
Two manual workflows (Actions → pick one → Run workflow). Neither runs on a schedule or on push.

**Update Blog** (`update-blog.yml`) publishes blog posts. Leave the form empty to republish the posts already in `content/blog`, or fill in `title`, `summary`, `tags` and `body` (type `\n` for a line break) to add a new post first. It validates, tests, builds, commits the new post and deploys to Vercel. It changes nothing but `content/blog`.

**Update Profile** (`update-profile.yml`) changes your details without editing files:
- `cgpa` (e.g. `8.7` or `8.7 / 10`) is written to the college entry in `content/profile.yml`.
- `resume` (an `https://` link or `Assets/<file>.pdf`) replaces the resume link.
- `skill_group` + `skills_add` / `skills_remove` add or remove skills (a new group name creates a group).
- `refresh` can also refresh **projects** (live GitHub status, stars, contribution calendar), **experience** (LinkedIn import) or both.
Blank fields change nothing. Values are validated, passed to the scripts through environment variables, and the result is committed and deployed. Projects and experience themselves are written in `content/projects.yml` and `content/experience.yml`; the refresh only updates the live data around them.

Both need the repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` when `deploy` is on; Update Profile also uses `PORTFOLIO_GH_TOKEN` for the contribution calendar.

## 3D brain model
The landing page renders a real brain mesh, `public/Assets/brain.bin`, produced by `node tools/build-brain-model.mjs` from the "Brain and Skull" model on OpenGameArt (CC0 / public domain, built over the author's MRI data; the source `.obj` is `tools/head_0.obj`). The tool welds the brain object, subdivides it twice, shortens the brainstem and packs it into a compact binary.

## LinkedIn experience
LinkedIn has no public profile API and scraping it is against its terms, so this uses LinkedIn's own export: LinkedIn → Settings & Privacy → Data privacy → Get a copy of your data → choose **Positions** → download, then put `Positions.csv` in `content/linkedin/`, commit it and run **Update Profile** with `refresh` set to `experience`. Imported roles appear under "Work experience". Entries in `content/experience.yml` are kept and win on a matching `id`.

Secrets and how to get them: see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md). Never commit `.env`.
