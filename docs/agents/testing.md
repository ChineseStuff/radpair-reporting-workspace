# Agent guide: testing

## Tools
- Vitest everywhere. API tests use `buildApp()` + `app.inject()` against a real Postgres (the `db` compose service locally, a `postgres:16` service in CI). No mocking of Prisma.
- Each API test file resets the tables it uses in `beforeEach` (truncate + minimal fixture). No shared mutable state between files; run API tests with `--no-file-parallelism` if needed.

## Required tests (spec §8)
- API: save → read round-trip with figure position and caption; stale `baseVersion` → 409; signed report refuses PUT and the DB content is unchanged; table-driven test over every AC-X2 bad input asserting the exact 4xx and code, never 500.
- Unit (`packages/shared`): document validator (depth, unknown node, extra key, duplicate image), `checkLaterality` table-driven cases.
- Unit (web): the autosave state machine with fake timers (debounce, queued save, failure → retry → saved, conflict pauses).

## Rules
- Test behaviour through public functions and HTTP, not internals.
- A bug fix comes with a test that fails without the fix.
- Never skip, delete or loosen a test to make CI green. Report the failure.
- Never claim tests pass without running them; paste the summary line.
