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

There is no top header: touch a point on the brain (or use the floating button / section chips on small screens) to open a section.

## Commands
```
npm install
npm run dev              # builds content, starts Vite
npm run content:update   # fetches GitHub data using GITHUB_TOKEN from .env
npm run content:linkedin # imports content/linkedin/Positions.csv (if present)
npm run check            # lint + typecheck + tests + production build
```

## Update workflow
One manual workflow, **Update Portfolio** (`workflow_dispatch`), with inputs `scope` (all / projects / experience) and `deploy`. It refreshes GitHub data (scope all/projects), imports LinkedIn positions (scope all/experience), validates, tests, builds, commits the generated content and deploys to Vercel.

## LinkedIn experience
LinkedIn has no public profile API and scraping it is against its terms, so this uses LinkedIn's own export: LinkedIn → Settings & Privacy → Data privacy → Get a copy of your data → choose **Positions** → download, then put `Positions.csv` in `content/linkedin/`, commit it and run **Update Portfolio** with scope `experience`. Imported roles appear under "Work experience". Entries in `content/experience.yml` are kept and win on a matching `id`.

Secrets and how to get them: see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md). Never commit `.env`.
