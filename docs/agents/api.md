# Agent guide: API and database

Applies to `apps/api/` and `packages/shared/`. Spec: requirements §2, §3, §7, §8.

## Shape
- One Fastify app built by `buildApp()` in `src/app.ts` (used by `server.ts` and by tests). Keep simple resources in one file under `src/routes/`. Report writes use `routes/reports/index.ts` for the handlers and `routes/reports/validators.ts` for request and document checks. Keep write guards with the Prisma write, not in the validators. No controllers/services/repositories split.
- Zod schemas live in `packages/shared` and are imported by both apps. Do not duplicate a schema in the web app.
- Prisma is the only DB access. Raw SQL only if Prisma cannot express it, and then explain why in the commit.

## Errors
- One error shape everywhere: `{ "error": { "code", "message", "details" } }`.
- Fixed route error codes and messages live in `src/lib/api-errors.ts`. Validation messages from Zod remain dynamic.
- Throw `AppError(status, code, message, details?)` from `src/lib/errors.ts`. One `setErrorHandler` maps `AppError`, Zod errors (422), Fastify body-limit (413), JSON parse (400) and content-type (415). Everything else becomes a 500 with no stack in the body, logged server-side.
- Never let bad input reach a 500. Every case in AC-X2 has an API test.

## Validation order for a write
1. Content type and body size (Fastify).
2. JSON depth ≤ 20 (`checkDepth`, before Zod).
3. Zod strict schema of the TipTap doc (`.strict()` on every object).
4. Business rules: image belongs to the study, no duplicate `imageId`, text ≤ 50,000 chars, ≤ 20 key images.
5. Optimistic-lock write: `updateManyAndReturn({ where: { studyId, version: baseVersion, status: 'draft' } })`. `baseVersion: 0` on save attempts a create without overwriting on a uniqueness conflict. A successful write returns the affected row, not a second read that could observe a later write. When no row changes, re-read and return 409 `REPORT_SIGNED` or `VERSION_CONFLICT` with `details.report`.

Report writes reject invalid `baseVersion` with `400 BAD_REQUEST` and `details.path: ["baseVersion"]`. Non-JSON media types return `415 UNSUPPORTED_MEDIA_TYPE`. An empty draft caption is allowed, but signing requires text and a caption for every key image.

## Rules
- Codes and limits come from the spec. Do not add, rename or remove an error code or endpoint without asking.
- Dates go out as ISO strings. IDs are UUIDs; a malformed id is 400, an unknown one is 404.
- The fault-injection header is honoured only when `ALLOW_FAULT_INJECTION=true`.
- Schema changes go through `prisma migrate dev --name <what>` and are committed with the migration.
