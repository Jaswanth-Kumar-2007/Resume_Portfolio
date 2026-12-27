<p align="center"><img src="docs/banner.svg" alt="Jaswanth Kumar, Full Stack AI Developer" width="100%"></p>

A black-and-white portfolio built with Vite and TypeScript. The landing page is a hollow 3D brain you can touch to open sections. On desktop, sections stack and slide over one another and the right-edge scrollbar opens into a section pill. On phones it is a header of section icons with one section on screen at a time.

## Quick start
```
npm install
npm run dev              # builds content, starts Vite
npm run check            # lint + typecheck + tests + production build
```

## Where things live
| What | Where |
| --- | --- |
| Headline, About, education (CGPA), skills, resume link, achievements | `content/profile.yml` |
| Projects and case studies (the six pinned repositories first) | `content/projects.yml` |
| Experience | `content/experience.yml` |
| Blog posts | `content/blog/*.md` |
| 3D brain (real mesh, CC0) | `public/Assets/brain.bin`, built by `tools/build-brain-model.mjs` |
| Page code | `src/` (`brain/`, `sections/`, `lib/`) |

## Updating the site from GitHub Actions
Two manual workflows (Actions → pick one → Run workflow). Neither runs on a schedule or on push.

- **Update Blog**: publish existing posts or add a new one from a form.
- **Update Profile**: change your CGPA, resume link and skills from a form, and optionally refresh projects and experience.

Step-by-step instructions with a worked example are in **[instruction.md](instruction.md)**. Secrets and tokens: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md). Never commit `.env`.

## Credits
The brain mesh (and the README banner, drawn from it by `tools/build-banner.mjs`) comes from "Brain and Skull" on [OpenGameArt](https://opengameart.org/content/brain-and-skull) (CC0 / public domain), subdivided and packed by `tools/build-brain-model.mjs`.
