# Architecture

Small, one-process back end, one SPA, one database. Spec: [requirements.md](requirements.md).

## Runtime

```
Browser ──HTTPS──> Caddy (TLS, :443) ──> app container (Fastify :3000) ──> Postgres 16
                                          ├─ /api/*     JSON API
                                          ├─ /images/*  seed images (static)
                                          └─ /*         built SPA (index.html fallback)
```

- **One origin** (`radpair.dovelaworks.com`): no CORS, no separate front-end host.
- All three run from one `docker-compose.yml` on the VPS. Postgres data is in a named volume, so it survives redeploys (AC-X3).
- Locally, `pnpm dev` runs Vite (:5173, proxying `/api` and `/images` to :3000) and the API against the compose `db`.

## Packages

| Package | Owns | Depends on |
|---|---|---|
| `packages/shared` | Zod schemas (API bodies, TipTap document), shared types, `validateReportDoc`, `checkLaterality` | zod |
| `apps/api` | Routes, error handler, Prisma schema/migrations/seed, static images | shared, fastify, prisma |
| `apps/web` | Pages, editor, autosave, UI primitives | shared, react, tiptap, tanstack query, shadcn/ui (Radix) |

## Data

Three tables: `studies`, `study_images`, `reports` (spec §2). The report body is TipTap JSON in a `jsonb` column; key images are `keyImage { imageId, caption }` nodes inside it, so their position is the document's position. `reports.version` is the optimistic lock. Report status `unread` is derived (no row).

## Front end

```
App (Router + QueryClient + Toaster)
├─ /                WorklistPage   useStudies() -> GET /api/studies
└─ /studies/:id     StudyPage      useStudy(id) -> GET /api/studies/:id
     ├─ StudyHeader (patient, SaveIndicator, Sign)
     ├─ ImageViewer (large image, thumbnails, Lightbox)     ┐ two panes ≥1024px,
     └─ ReportEditor (TipTap + Toolbar + keyImage NodeView)  ┘ tabs below
          ├─ useAutosave(editor, study)  -> PUT /api/studies/:id/report
          └─ LateralityPanel             -> checkLaterality(study, doc) (shared, client-side)
```

## Save flow

1. Editor `update` → `useAutosave` marks `dirty`, debounces 1 s (max 5 s).
2. `PUT /report { content, baseVersion }`. One request in flight; edits during it are queued to be coalesced.
3. Server: size/type → depth ≤ 20 → strict Zod → business rules → `UPDATE … WHERE version = base AND status = 'draft'`.
4. `200 { version }` → `saved`, next save uses the new version. `409` → `conflict`, autosave pauses, dialog. Network/5xx → `failed`, backoff retry. Other 4xx → `failed`, no auto-retry. Text is never reset.
5. Leaving the page flushes first; if the flush fails, navigation is blocked with a message.

Signing reuses the same guard: flush → confirm → `POST /sign { baseVersion }` → read-only editor. The server rejects any later write with 409 `REPORT_SIGNED`.

## Errors

Every non-2xx response is `{ error: { code, message, details } }`, mapped in one Fastify error handler. Unknown errors become a 500 without a stack; validation and limits are always 4xx.

## Deliberately not here

No auth, no message queue, no cache layer, no websocket, no object storage, no separate service per concern. Each would add explaining time without serving an acceptance criterion.
