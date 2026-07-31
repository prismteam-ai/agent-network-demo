# Agent Network Demo

Password-gated **Agent Capability Mesh** catalog: a browsable inventory of Soofi platform agents, pillars, AIG mapping, and solution architecture diagrams.

## Quick start

1. `npm install`
2. `cp .env.example .env.local` and set `CATALOG_PASSWORD`
3. `npm run dev` — open [http://localhost:3000](http://localhost:3000) (redirects to `/catalog` after login)

## Routes

| Path | Purpose |
|------|---------|
| `/login` | Password gate |
| `/catalog` | Main catalog UI |

## Maintenance scripts

Regenerate agent architecture PNGs from Mermaid definitions in `app/catalog/data.ts`:

```bash
npm run render:catalog-diagrams
```

Download solution-architecture figures from the source Google Doc:

```bash
npm run download:doc-images
```

Create a Google Doc from catalog markdown:

```bash
npm run create:catalog-doc
```

Doc scripts require Google service account credentials — see `.env.example`.

## Repository layout

| Path | Purpose |
|------|---------|
| `app/catalog/` | Catalog UI, agent data, AIG mapping |
| `app/login/` | Password login form |
| `public/catalog/` | Architecture diagram PNGs |
| `lib/diagram-*.ts`, `lib/google-*.ts` | Diagram rendering and Google Doc tooling |
| `scripts/` | Catalog maintenance scripts |
| `agent-architecture-diagram-playbook.md` | Diagram authoring handoff guide |

## Deploy

Deploy as a standard Next.js app (e.g. Vercel). Set `CATALOG_PASSWORD` in the host environment.
