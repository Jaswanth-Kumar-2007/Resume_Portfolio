# Environment variables and secrets

Four values are needed. **Never commit them.** `.env` is git-ignored; commit only `.env.example` (placeholders).
On GitHub they live in **Settings → Secrets and variables → Actions → New repository secret**.

| Name | Used for | Where it comes from |
| --- | --- | --- |
| `PORTFOLIO_GH_TOKEN` (local name: `GITHUB_TOKEN`) | contribution calendar, live repo status | GitHub token, below |
| `VERCEL_TOKEN` | deploying | Vercel token, below |
| `VERCEL_ORG_ID` | deploying | `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | deploying | `.vercel/project.json` |

## 1. GitHub token (`PORTFOLIO_GH_TOKEN`)
1. GitHub → profile photo → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Resource owner: your account. Repository access: **All repositories** (or the ones in `content/projects.yml`).
3. Repository permissions: **Metadata: Read-only** and **Contents: Read-only**. No write permissions are needed.
4. Generate, copy the token once, and save it as the secret `PORTFOLIO_GH_TOKEN`.

If the contribution calendar stays empty, a classic token with `read:user` scope is the fallback.

## 2. Vercel token (`VERCEL_TOKEN`)
Vercel dashboard → profile menu → **Settings → Tokens → Create**. Name it (for example "portfolio-actions"), pick your scope, and copy it into the secret `VERCEL_TOKEN`.

## 3. Vercel IDs (`VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`)
In this repository's folder:

```bash
npx vercel login
npx vercel link        # choose your existing portfolio project
cat .vercel/project.json
```

The file contains `"orgId"` (→ `VERCEL_ORG_ID`) and `"projectId"` (→ `VERCEL_PROJECT_ID`). `.vercel/` is git-ignored.
Alternatively: Vercel project → **Settings → General** shows the Project ID; your team or account **Settings** shows the ID used as the org ID.

## 4. Allow the workflow to commit
Settings → Actions → General → **Workflow permissions → Read and write**.

## Local use (optional)
```bash
cp .env.example .env     # already created for you; fill in GITHUB_TOKEN
npm run content:update   # fetches live status + contributions into content/live.generated.json
```
