# AGENTS.md

Guidance for every coding agent (orchestrator and sub-agents) working in this repository.

## What this is

A take-home exercise for RADPAIR: a small radiology reporting workspace. A worklist of studies, and a report editor where a radiologist writes a report, places captioned key images inline, autosaves, and signs. Node + Fastify API, PostgreSQL, React + TipTap front end, deployed with Docker Compose behind Caddy at `https://radpair.dovelaworks.com`.

**The spec is [docs/requirements.md](docs/requirements.md).** It is the source of truth for scope, API shape, limits and acceptance criteria (AC-*). If this file and the spec disagree, the spec wins; say so.

## Rule zero: keep it simple

This is an interview assessment with a fixed time budget and a long list of required features. Finishing every baseline item, working and deployed, then we will move on Go Further features.

- We must always maintain the idea of ​​building from simplicity. **always seeking to meet the acceptance criteria.**. No extra complex layers, or patterns, or overengineering or generality "for later". There is no later in this case.
- No new abstraction until the second real use. No generic repositories, service containers, event buses, plugin systems, custom hooks frameworks, config systems or state libraries beyond what is listed in the spec unless we identify a need for abstraction during development.
- Prefer boring, well-known code over sophisticated and unreadable code.
- Do not add features, options or polish that the spec does not ask for. Ideas go in `docs/BACKLOG.md`, not in code.
- If a task is turning out much bigger than its phase budget in [docs/development_plan.md](docs/development_plan.md), **stop and ask** instead of pushing through. Use the plan's cut list.
- When two options both meet the spec, pick the one with less code and fewer dependencies.

## This is not the code you know

Treat the repository as the source of truth. TipTap, Prisma, Fastify, Tailwind, React Router and TanStack Query have all changed their APIs across major versions. Check the version in `pnpm-lock.yaml` and the installed package's types before relying on a remembered API. If the code shows something different from what you expect, say what it shows and ask before changing that behaviour.

## Commands

Run from the repository root. Requires Node (version in `.nvmrc`), pnpm and Docker.

```sh
pnpm install
pnpm db:up          # Start Postgres in Docker (docker compose up -d db)
pnpm db:migrate     # Apply Prisma migrations
pnpm db:seed        # Seed studies, images and sample reports
pnpm dev            # API on :3000 and web on :5173 (Vite proxies /api)
pnpm typecheck
pnpm lint
pnpm format         # Format changed files
pnpm format:check   # Check formatting (CI)
pnpm test           # Unit + API tests (API tests need the db running)
pnpm build
docker compose up --build   # Full stack exactly as deployed
```

Keep this block in sync when scripts change.

## Project map

- `apps/api/` - Fastify server: `src/routes/`, `src/lib/` (db, errors, validation), `prisma/` (schema, migrations, seed), `static/images/` (seed images + `CREDITS.md`), `test/`.
- `apps/web/` - React + Vite SPA: `src/pages/` (Worklist, Study), `src/editor/` (TipTap setup, `keyImage` node), `src/features/` (autosave, laterality panel), `src/ui/` (design-system primitives), `src/api/` (fetch client + query hooks), `src/lib/` (small pure helpers such as date formatting).
- `packages/shared/` - Zod schemas, shared types, the report document validator and `checkLaterality`. Used by both apps.
- `docs/` - requirements, plans, and agent guides.

## Referenced docs

Read a linked doc when it is relevant to the task. Its rules are mandatory and override this file. If you cannot read a relevant doc, say so instead of guessing.

- [docs/requirements.md](docs/requirements.md) - Always, before starting a task. Find the AC-* it serves.
- [docs/development_plan.md](docs/development_plan.md) - Phases, budgets, cut list, and why each technical choice was made.
- [docs/architecture.md](docs/architecture.md) - Request flow, save flow, folder ownership.
- [docs/design_system.md](docs/design_system.md) - Before any change that renders UI.
- [docs/agents/api.md](docs/agents/api.md) - Before touching routes, validation, Prisma or error handling.
- [docs/agents/editor.md](docs/agents/editor.md) - Before touching TipTap, key images, autosave, conflicts or signing.
- [docs/agents/testing.md](docs/agents/testing.md) - Before adding or changing tests.
- [docs/agents/deploy.md](docs/agents/deploy.md) - Before touching Docker, Caddy, CI or the VPS.

## Design system rules

Details in [docs/design_system.md](docs/design_system.md).

- Use the primitives in `apps/web/src/ui/` (Button, Dialog, Badge, ...). Do not style raw `<button>`, `<input>` or `<dialog>` in pages or features.
- Theme tokens only: no hex colours, no arbitrary Tailwind values (`w-[37px]`), no inline styles except computed sizes in the image viewer.
- If no primitive or token fits, ask. Do not invent a one-off.

## AI usage log

The README must explain how agents were used, including at least one place where agent output was corrected or rejected. When you or the user reject, correct or redo agent output, add one line to `docs/AI_NOTES.md`: date, what was proposed, what was done instead, why.

## Validation before "done"

- Run `pnpm typecheck`, `pnpm lint` and the relevant tests. For UI changes, also run `pnpm build`.
- Never claim tests pass, or that something works, unless you ran it. Report what you ran and the result.
- Name the AC-* items the change satisfies. If an AC is only partly met, say what is missing.

## Tests are required

Unit tests (Vitest) and API tests (Vitest + Fastify `app.inject` against real Postgres) are required, not optional. Every API change ships with an API test. Details in [docs/agents/testing.md](docs/agents/testing.md). Playwright is a stretch goal only.

## Change Boundaries
- Dependencies listed in the spec (§1) are pre-approved. **Ask before adding any other dependency.**
- **Ask before changing the API contract** (paths, bodies, error codes in spec §3), the data model (§2), CI, Docker or deploy config.
- Never add secrets, `.env` files, credentials, environment-specific private values or real patient data to source control. Seed data is obviously fake.
- If a pre-commit hook or CI step fails, stop and report it. Do not disable, skip or bypass it, and never skip or delete a test to get green.
- Preserve unrelated working-tree changes. Do not reset, discard, or overwrite user changes.
- Do not commit or push unless explicitly requested.
