# Portfolio

Vite + TypeScript site with a 3D brain that doubles as the navigation, a live neural-network lab, case studies, and GitHub activity.

## Structure
- `content/profile.yml` – headline, About, education, skills (used / learning, no percentages), contact.
- `content/projects.yml` – projects and optional `case_study` text. Empty fields are not rendered.
- `content/experience.yml` – experience entries; `project:` links open a case study.
- `content/blog/*.md` – articles.
- `content/live.generated.json` – last-good GitHub snapshot (repo status, contributions). **Commit this file.**
- `src/brain/` – 3D brain + hotspots; `src/nn/` – real MLP and visualizer; `src/sections/` – page sections.

There is no top header: touch a point on the brain (or use the floating button / section chips on small screens) to open a section.

## Commands
```
npm install
npm run dev              # builds content, starts Vite
npm run content:update   # fetches GitHub data using GITHUB_TOKEN from .env
npm run check            # lint + typecheck + tests + production build
```

## Update workflow
One manual workflow, **Update Portfolio** (`workflow_dispatch`), with inputs `scope` (all / projects / experience) and `deploy`. It refreshes GitHub data, validates, tests, builds, commits the snapshot and deploys to Vercel.

Secrets and how to get them: see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md). Never commit `.env`.
