# MIZAN

**Primary-source verification, by NAQSHIO.** *Engineering a lasting impact.*

MIZAN checks viral forwards, quotes and posts about Islam against verdicts written and approved by named
scholars, with the Quran, hadith and historical sources behind each one. When MIZAN does not know, it says so
and sends the question to scholars. It never presents an AI guess as a verdict.

## What is in this repository

| Path | What it is |
|---|---|
| `apps/web` | Next.js 15 app: story (Act I), verification workspace (Act II), public analytics (Act III), `/engineering` (Act IV), admin console, scholar dashboard and studio, public API, evidence cards, text-only mode |
| `packages/shared` | Zod contracts, normalization and fingerprinting, matching thresholds, AI provider clients |
| `workers/scanner` | Autonomous scanner run by GitHub Actions every 30 minutes |
| `extension` | Chrome/Edge Manifest V3 quick-lookup extension |
| `supabase` | Migrations (source of truth for the schema), structural seed, pgTAP security tests |
| `scripts` | CI guards (RLS coverage, auth config, seed, bundle budget) and the Super Admin bootstrap |
| `.kiro/specs/mizan` | Requirements, design and the task plan |

## Architecture in one paragraph

Visitors and the extension call Next.js route handlers, which validate every request with Zod and read
Supabase PostgreSQL through row-level security. Verification is retrieval only: an exact fingerprint match,
then a pgvector similarity search over scholar-published verdicts, with embeddings cached in PostgreSQL so a
repeated question costs no AI tokens. Unknown claims become deduplicated scholar alerts. Scholars resolve them
in the studio, which publishes the verdict, citations, fiqh perspectives and embedding in one transaction.
The scanner reads public posts from official APIs (YouTube, Reddit, Bluesky) and, only where an admin enables
it, a paced Playwright session (X, Instagram, TikTok). It replies only with scholar-approved templates and
only for verdicts a scholar cleared for auto-reply.

## Local development

```bash
pnpm install
supabase start                     # local Postgres, Auth and Realtime (Docker)
cp apps/web/.env.example apps/web/.env.local   # fill in the values printed by `supabase start`
pnpm --filter @mizan/web dev
```

Useful commands:

```bash
pnpm typecheck && pnpm lint && pnpm test   # same gates as CI
supabase test db                           # pgTAP RLS and constraint tests
pnpm generate:types                        # regenerate packages/shared/src/db.types.ts
pnpm check:rls && pnpm check:seed && pnpm check:auth
```

The app builds and runs without any secrets: database-backed features show an explicit "not configured"
state and API routes answer `503` with a problem+json body.

## Documentation

- [Runbook](docs/RUNBOOK.md): deployment, secrets, bootstrap, scanner operations, incident steps
- [Content guide](docs/CONTENT-GUIDE.md): how scholars add sources and publish verdicts
- [Engineering standards](.kiro/steering/engineering-standards.md)

## License

Apache-2.0, see [LICENSE](LICENSE).
