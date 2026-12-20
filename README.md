# RADPAIR reporting workspace

A worklist of studies and a report editor: write a report, place captioned key images in it, autosave, sign. **Live:** <https://radpair.dovelaworks.com> · Go further: **laterality check**.

Fastify + Prisma + PostgreSQL 16, React + TipTap 3 + TanStack Query + Tailwind 4, in a pnpm workspace. Docker Compose (app, Postgres, Caddy) on a VPS; GitHub Actions runs typecheck, lint, tests and build on every push.

## Run it locally

- **One command:** `docker compose up --build`, then open <http://localhost> (migrates and seeds on first start).
- **Development** (Node 24, pnpm, Docker): copy `.env.example` to `.env`, then `pnpm install && pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev` (web :5173, API :3000).
- **Checks:** `pnpm typecheck && pnpm lint && pnpm test`. API tests use their own `radpair_test` database.
- **Fail a save:** add `?failSave=1` to a study URL (honoured only with `ALLOW_FAULT_INJECTION=true`, on in the demo).

## Decisions on the open points ("Your call")

- **Placing and moving a key image.** A key image is its own block (`keyImage { imageId, caption }`), never inside a sentence. Drag a thumbnail into the text, or use **Insert at cursor** (touch, narrow screens, keyboard); focus then moves to the caption. Move it by its drag handle, the ↑/↓ buttons or Alt+↑/↓. *Why:* drag is what users expect, and the button makes every path work without a mouse. As a block between paragraphs, it sits next to its finding and never splits a sentence.
- **Two tabs that disagree.** Every save sends `baseVersion`; the server writes only `WHERE version = $base AND status = 'draft'`. A stale tab gets `409`, autosave pauses, and a dialog offers **Keep mine**, **Use the other version** (my text goes to the clipboard first) or **Decide later**. *Why:* enforced by the server with simple SQL, and the person decides. Tab locks (stale locks) and real-time merging (days of work) were rejected.
- **Text deleted around a key image.** Editing inside a paragraph never touches a figure. Backspace/Delete next to one selects it first; a second press removes it. A selection spanning a figure deletes it, like Word, with an Undo toast. *Why:* deleting images with their text punishes rewording; keeping them breaks "delete this section". No single keystroke loses an image.
- **Narrow window.** Below 1024 px the panes become **Images | Report** tabs. Save state and Sign stay in the header on both tabs, and the Report tab has an image tray with Insert buttons. No sideways scroll down to 360 px. *Why:* side by side, neither image nor text is readable on a small screen; tabs give each the full width. The save state must never hide, and the tray places images without switching tabs or dragging (which touch cannot do).
**API and data model.** Base path `/api`, JSON only.

| Endpoint | Body | Returns |
|---|---|---|
| `GET /studies` | | Worklist: each study with its `reportStatus` (unread, draft, signed) |
| `GET /studies/:id` | | The study, its images and its report (or `null`) |
| `PUT /studies/:id/report` | `{ content, baseVersion }` | Saves the draft (`baseVersion: 0` creates it); returns the new `version` |
| `POST /studies/:id/report/sign` | `{ baseVersion }` | The signed report |
| `GET /health` | | 200, or 503 if the database is down |

Tables: `studies`, `study_images`, `reports` (one per study: `content jsonb`, `version`, `status`, signer); "unread" means no report row. Errors share one shape, `{ error: { code, message, details } }`: 400 bad JSON or nesting over 20, 413 over 1 MB, 415 wrong type, 422 invalid document (with its path), 409 `VERSION_CONFLICT` (with the server's copy) or `REPORT_SIGNED`. *Why:* key images live *inside* the document, so a reload restores their position by construction; a positions table would drift from the text. One report per study fits a final signature. `version` is the two-tab lock. Signing has its own endpoint so the server can refuse an empty report or missing captions. A stable `code` lets the front end act on each error.

## Other decisions

- **Saving.** 1 s debounce (at most 5 s), one request in flight, edits coalesced, backoff retry on network/5xx, text never reverted; the indicator always shows the save state. Leaving a study saves first and stays put if that fails. *Why:* races are where trust is lost, so autosave is a pure state machine with fake-timer tests.
- **Signing.** Saves first, then confirms. Template headings alone count as empty; empty captions block signing. A signed report is final.
- **Laterality check (Go further).** A deterministic function in `packages/shared` (left/right/bilateral, `Lt`/`Rt`, uppercase `L`/`R`) compares the text with the study side and Impression with Findings, skipping simple negations and Clinical history. Warnings show under the editor and in the sign dialog; **Show** selects the word. *Why:* left/right mistakes are a real safety issue, and a check without a model is testable and explainable.
**Green check**I Asked to place a green check in the thumbnails’s top-left corner with an “Already in report” tooltip instead of an “In report” badge, so all thumbnails keep the same height; screen readers still hear “In report”

## Left out, and next with another day

Addenda for signed reports, report history, restoring unsaved text from `localStorage`, an "open in another tab" notice, a Playwright end-to-end test in CI, and deploys from CI.

With more time, I would also put real care into the look and feel. The interface works and is consistent, but I would like it to feel calm and refined, the kind of tool a radiologist is glad to spend a whole shift in: a more careful visual rhythm, a dark theme selector, quieter surfaces that leave the images in front, and small touches of motion and feedback that make every action feel deliberate.

## How I worked with agents

- **Spec first.** Before code, I wrote with an agent the [requirements](docs/requirements.md) (acceptance criteria), a [phased plan](docs/development_plan.md) with budgets and a cut list, `AGENTS.md` and per-area guides in `docs/agents/`. Rule zero: the simplest thing that meets the criteria.
- **Split.** One main agent built each phase. Sub-agents took bounded jobs: sourcing licensed images, read-only code mapping, and an **independent verifier** for risky code (autosave, conflicts, signing).
- **Verification.** Tests written red first (Vitest; API tests via `app.inject` on real Postgres, including a table of bad inputs that must never return 500), browser checks on a scratch database, and my review of each diff. I kept a log of decisions and corrections while building.
- **Corrected or rejected.** (1) The image sub-agent accepted radiographs with burned-in scan dates, a hospital name and technologist initials, because they showed "no patient identifiers". I had all 23 re-audited and cropped or replaced: de-identified means nothing traceable. (2) It Was founded three autosave defects the agent's own tests missed, such as a late response turning a signed report back into a draft on screen and race conditions. Each got a failing test, then a fix. (3) The shadcn CLI dry run would have installed an unrelated npm package named `cn`, so I wrote the UI primitives by hand. (4) I Asked to place a green check in the thumbnails's top-left corner with an “Already in report” tooltip instead of an “In report” badge, so all thumbnails keep the same height; screen readers still hear “In report”
