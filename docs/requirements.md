# requirements.md — RADPAIR Radiology Reporting Workspace
**Labels used below**
- **[BRIEF]**: the brief requires it. A miss fails the submission.
- **[DECIDED]**: explicitly decided by user it during the Q&A.

---

## 0. Constraints

| Item | Value |
|---|---|
| Effort target | About 3 to 4 hours of agent-assisted build, plus deploy and README |
| Users | One user, no login. The signer's display name is a constant, "Dr. Demo Radiologist" |
| Data | At least 8 seeded studies with public or placeholder images. No real patient data, no DICOM [BRIEF] |
| Front end | TypeScript + React [BRIEF] |
| Priority order | 1) every baseline item works in the deployed app, 2) robustness and polish, 3) one Go further item done well |

---

## 1. Stack

### 1.1 Back end: Node + TypeScript + Fastify [DECIDED]

| Option | Pros | Cons |
|---|---|---|
| **Node + Fastify** | One language end to end. Zod schemas in `packages/shared` validate on both client and server, so they can't drift. Fastify has a built-in central error handler, which makes "never a 500" easy. Fast tests through `app.inject()`. |  |
| Node + Express | most familiar. | error handling by hand, which is more room for a stray 500. |
| Python + Flask | Matches RADPAIR's stack, which is a nice talking point. | Two languages, no shared types |

ORM: **Prisma** [DECIDED]. Simple: one schema file, typed client, `prisma migrate`, and a seed script. Drizzle is the alternative: closer to SQL and lighter, but with fewer guides. The optimistic-lock update uses `updateMany({ where: { studyId, version, status: 'draft' } })` and checks `count`.

### 1.2 Database: PostgreSQL [DECIDED]
Studies, images and reports are relational. The report document is stored as **JSONB**. Optimistic locking is a single `UPDATE … WHERE version = $n`. no-sql gains nothing here.

### 1.3 Editor: TipTap [DECIDED]
It handles custom block nodes the best: atom nodes, node views in React, native node drag, and a JSON document that round-trips exactly.

### 1.4 Front end
Vite + React + TypeScript, React Router, TanStack Query (server state, retries), TipTap, Tailwind CSS + Radix UI primitives (dialog, tabs, toast, tooltip). The visual design follows `design_system.md`.

### 1.5 Repository layout
A pnpm monorepo: `apps/web`, `apps/api`, `packages/shared` (Zod schemas, types, the laterality checker). It has one root `README.md` and `AGENTS.md`.

### 1.6 Hosting: Hostinger VPS with Docker Compose [DECIDED]

| **Hostinger VPS** | Always on, no cold starts, data never expires. Docker Compose (Postgres + app + Caddy with automatic HTTPS) doubles as the one-command local start. | It needs a domain or subdomain pointed at the VPS for HTTPS. Deploy is a GitHub Action over SSH or a manual `git pull && docker compose up -d --build`. |

Deploy shape: **one origin**. Caddy terminates HTTPS and proxies to the app container. Fastify serves `/api/*` and the built SPA (with a fallback to `index.html`), so there's no CORS. The Dockerfile is multi-stage. Migrations run on container start, and the seed runs only when the database is empty. The same `docker compose up` works locally.

Domain [DECIDED]: **`radpair.dovelaworks.com`**, a subdomain of a Cloudflare-managed domain, serves both the app and the API (`/api`), on the same origin. Set an `A` record to the VPS IP as **DNS only**, so Caddy can get a Let's Encrypt certificate through the HTTP challenge. Switching on the Cloudflare proxy later means using Full (strict) SSL mode. Open ports 80 and 443 in the VPS firewall.

VPS state [DECIDED]: nothing is deployed, nor initialized so before deploying, check with `docker ps` and `ss -tlnp` for 80/443 and 3000 availability so Caddy can bind 80/443. Deploying through Dokploy's Traefik is an alternative to consider, but it adds an extra tool.

### 1.7 CI: GitHub Actions [DECIDED]
Runs on every push and PR: install, typecheck, lint, unit tests, and API tests against a `postgres:16` service container. Playwright is **not required** by the baseline. It's the stretch goal in §9.

### 1.8 Images: static files in the repo, metadata in the database [DECIDED]
There's no upload feature, so object storage (S3 or B2) adds cost and setup for nothing. Commit about 24 compressed JPG/WebP files (2 to 4 per study, ≤ 300 KB each) under `apps/api/static/images/`, served at `/images/...`. The `study_images` table stores the URL, label and dimensions.
- Source: public, de-identified images with an open license, such as **Wikimedia Commons** radiographs and CT slices under CC0, public domain or CC BY. Record each file's source URL and license in `apps/api/static/images/CREDITS.md`. **[GUESS]** Check each image's license when picking it.
- Don't use AI-generated images. They look fake to a radiology company.
- Patient names and MRNs are obviously fake (for example "Test Patient 01", MRN `DEMO-0001`).

---

## 2. Data model

```
studies
  id            uuid pk
  accession     text unique          -- "ACC-2026-0001"
  patient_name  text                 -- fake
  patient_mrn   text                 -- fake
  patient_sex   text                 -- 'F' | 'M' | 'O'
  patient_dob   date
  modality      text                 -- 'CR' | 'CT' | 'MR' | 'US'
  body_part     text                 -- 'Knee', 'Chest', ...
  laterality    text                 -- 'left' | 'right' | 'bilateral' | 'none'
  description   text                 -- "XR LEFT KNEE 3 VIEWS"
  study_date    timestamptz
  priority      text                 -- 'routine' | 'urgent' | 'stat'

study_images
  id         uuid pk
  study_id   uuid fk -> studies
  url        text
  label      text                    -- "AP", "Lateral", "Axial 24"
  width, height int
  sort_order int

reports
  id          uuid pk
  study_id    uuid fk unique -> studies   -- one report per study
  status      text  'draft' | 'signed'
  content     jsonb                       -- TipTap document JSON
  version     int not null default 1      -- optimistic lock
  created_at, updated_at timestamptz
  signed_at   timestamptz null
  signed_by   text null
```

- **Unread** is derived: the study has no `reports` row. The first successful save creates the row with `draft` status. The worklist computes `unread | draft | signed`.
- **Key images live inside `content`** as `keyImage` nodes `{ imageId, caption }`. Their position in the document is their position in the report, so a reload restores them exactly. A separate table with "position" columns would drift from the text.
- Seed: **8 to 10 studies** across modalities and lateralities, some unread, one or two drafts with key images already placed, and one signed.

---

## 3. API

Base path `/api`. Every request and response is JSON. Every error uses one shape:

```json
{ "error": { "code": "VERSION_CONFLICT", "message": "Human-readable text", "details": {} } }
```

| Method & path | Purpose | Success | Errors |
|---|---|---|---|
| `GET /api/health` | Liveness and database check | 200 | 503 |
| `GET /api/studies` | Worklist: study + `reportStatus` + `updatedAt` | 200 | |
| `GET /api/studies/:id` | Study + images + report (`content`, `version`, `status`, `signedAt`, `signedBy`), or `report: null` | 200 | 400 bad uuid, 404 |
| `PUT /api/studies/:id/report` | Save the draft. Body `{ content, baseVersion }`. `baseVersion: 0` means "create" | 200 `{ version, updatedAt, status }` | 400, 404, 409 `VERSION_CONFLICT` (includes the server's current report), 409 `REPORT_SIGNED`, 413, 415, 422 |
| `POST /api/studies/:id/report/sign` | Sign. Body `{ baseVersion }` | 200 report | 404, 409 `VERSION_CONFLICT` / `REPORT_SIGNED`, 422 `REPORT_EMPTY` |
| `GET /api/studies/:id/laterality` *(optional)* | Server-side laterality check. The client may run the same shared function locally | 200 `{ issues[] }` | |

### 3.1 Validation [DEFAULT limits]
- Request body ≤ **1 MB**, otherwise **413** `PAYLOAD_TOO_LARGE`.
- Malformed JSON gives **400** `INVALID_JSON`. A wrong content type gives **415**.
- JSON nesting depth ≤ **20**, checked *before* the schema parse, otherwise **400** `TOO_DEEPLY_NESTED`.
- `content` must match a strict Zod schema of the TipTap document. Only these are allowed:
  - Nodes: `doc`, `paragraph`, `heading` (levels 2 and 3), `bulletList`, `orderedList`, `listItem`, `text`, `hardBreak`, `keyImage`
  - Marks: `bold`, `italic`, `underline`
  - Unknown types or extra keys give **422** `INVALID_DOCUMENT`, with the failing path in `details`.
- Text length ≤ **50,000** characters total. At most **20** key images.
- `keyImage.imageId` must belong to **this study**, otherwise 422 `UNKNOWN_IMAGE`. Each `imageId` may appear **once**, otherwise 422 `DUPLICATE_KEY_IMAGE`.
- `keyImage.caption` is trimmed, plain text, **1 to 200** characters *at signing*. An empty caption is allowed in a draft save, because a just-inserted figure has no caption yet and would otherwise fail autosave. Signing with an empty caption returns 422 `CAPTION_REQUIRED`, and the UI points to the figure.
- `baseVersion` must be a non-negative integer.
- **Every** unexpected error maps to a structured 500 with no stack in the body. A test asserts that the inputs in §8 never return 500.

### 3.2 Concurrency and signing on the server [BRIEF + DECIDED]
- A save is `UPDATE reports SET content, version = version + 1 … WHERE study_id = $1 AND version = $base AND status = 'draft'`. If no row is updated, the server re-reads the report and returns `REPORT_SIGNED` or `VERSION_CONFLICT` with the current copy.
- Signing goes through the same guard. A signed report refuses all writes on the server, not only in the UI.

---

## 4. Worklist [BRIEF]

- Table columns: patient (name, MRN), accession, study description, modality, date, priority, **status badge** (Unread / Draft / Signed). Sorted by date, newest first.
- Status filter tabs: All, Unread, Draft, Signed (with counts). Free-text search is optional.
- The whole row is clickable and keyboard focusable. Enter opens the study.
- States: a **loading** skeleton, an **empty** state (no studies, or no match for the filter), and an **error** state with a Retry button.
- Returning from the editor shows the updated status immediately (query invalidation).

**Acceptance criteria**
- [ ] AC-W1: the deployed worklist shows ≥ 8 seeded studies, each with the correct Unread/Draft/Signed status.
- [ ] AC-W2: opening a study, typing, then pressing "Back to worklist" (or browser back) flushes the pending save first. On return the study shows Draft, and reopening it shows the text.
- [ ] AC-W3: if the flush fails, navigation is held and the user is told, so work is never silently dropped.

---

## 5. Report editor

### 5.1 Layout and narrow screens [DECIDED: tabs on narrow]
- **≥ 1024 px:** two panes. Left is the **image viewer** (a large image plus a thumbnail strip). Right is the **report editor** with a header showing patient and study info, the save indicator and the Sign button. A study info bar sits on top.
- **< 1024 px:** the panes become **tabs** ("Images" | "Report"). The save indicator and Sign stay in the sticky header on both tabs. The Report tab has a collapsible **thumbnail tray** above the editor, so images can be inserted without switching tabs, using the button rather than dragging.
- Below 360 px nothing breaks. There's no horizontal scrolling except inside the large image view.

### 5.2 Viewing images [BRIEF]
- Thumbnails show a label ("AP", "Lateral"). Clicking one shows it large in the viewer pane.
- A **lightbox** (Enter, double-click, or an expand icon) shows the image full screen, with ←/→ to move between images and Esc to close. Fit-to-screen is the default; zoom is optional.
- A thumbnail already placed in the report shows an "In report" badge.

### 5.3 Rich text [BRIEF]
- TipTap with paragraphs, H2/H3 (for "Findings" and "Impression"), bold, italic, underline, bullet and numbered lists, and undo/redo.
- A compact toolbar plus standard shortcuts (Ctrl/⌘+B, I, U, Z, Shift+Z).
- A new report starts from a template: headings "Clinical history", "Technique", "Findings", "Impression" with empty paragraphs.

### 5.4 Key images: placing, moving, editing, removing [BRIEF + DECIDED: drag and drop first, with a button alternative]
A key image is a **block-level atom node** (`keyImage`). It renders as a figure: a thumbnail, the image label, an editable caption and a small toolbar.

Placing:
1. **Drag** a thumbnail from the viewer strip or tray into the editor. A drop-cursor line shows where it lands, between blocks.
2. **"Insert at cursor"** button on each thumbnail (and in the lightbox). It inserts after the block holding the cursor. This is what works on touch, on narrow screens and from the keyboard.
3. After inserting, focus moves to the new figure's caption field.

Moving:
- **Drag** the figure by its handle to a new position, with the same drop cursor.
- Figure toolbar buttons **↑ / ↓** move it one block up or down. Shortcut: Alt+↑/↓ while the figure is selected.

Editing the caption: click it and type inline (a plain-text input, ≤ 200 characters with a live counter near the limit). Enter or Esc returns focus to the text.

Removing: a **trash** button on the figure, or Delete/Backspace while the figure is selected. A toast says "Key image removed · Undo".

### 5.5 Deleting text around a key image
User pointed out that deleting the image with its text punishes rewording, while keeping it breaks Word-like "delete this whole section". The rule below gives both:
- Key images are their **own block**, never inside a sentence. Editing or deleting text **inside paragraphs** never touches them, so rewording is safe.
- Backspace at the start of the paragraph after a figure (or Delete at the end of the paragraph before one) **selects the figure first**. A second press deletes it. The user can't delete one by accident with a keystroke.
- A **range selection that spans a figure** deletes it along with the text, like Word, and the "Key image removed · Undo" toast appears. Ctrl/⌘+Z restores it in place.
- Whatever happens, the thumbnail loses its "In report" badge, so the image can be placed again.

### 5.6 Duplicate images
**An image can appear at most once per report.**
- Dragging or inserting an image that's already placed doesn't add a second copy. The editor scrolls to the existing figure, highlights it briefly, and a toast says "Already in report".
- Copy/paste of a figure inside the editor is blocked by the same rule: the pasted duplicate is dropped and the toast shown.
- The server enforces it too (`422 DUPLICATE_KEY_IMAGE`).

**Acceptance criteria (editor)**
- [ ] AC-E1: the user can view each study image and open it larger, then close it again.
- [ ] AC-E2: the user can type formatted text (a heading, bold, a list), and it survives a reload exactly.
- [ ] AC-E3: the user can place a key image by drag **and** by the Insert button, at a chosen position between paragraphs.
- [ ] AC-E4: the user can move a key image by drag **and** by the ↑/↓ buttons, edit its caption, and remove it.
- [ ] AC-E5: after a reload, every key image is in the same place with the same caption.
- [ ] AC-E6: deleting text inside a paragraph next to a figure leaves the figure in place. Deleting a selection that spans it removes it, and Undo brings it back.
- [ ] AC-E7: a second copy of the same image can't be added through the UI, and the API rejects it with 422.
- [ ] AC-E8: below 1024 px the screen switches to tabs, and an image can still be inserted from the Report tab.

---

## 6. Saving the radiologist can trust [BRIEF]

### 6.1 Autosave
- Debounced: saves **1 s after typing stops**, and at least **every 5 s** during continuous typing. Saves also flush on route change, on `visibilitychange` (hidden) and on blur.
- Only one request is in flight at a time. Typing never waits for a save.
- Changes made during a save are coalesced, not queued: when the save returns, only the latest document is sent, once, with the new `baseVersion`. Intermediate states are never sent.
- In-flight requests are never aborted to send a newer one: the server may already have written it, and the next save would conflict with itself.
- A save request times out after 15 s and is then treated as a network error (§6.2).
- Lost response: if a save gets 409 `VERSION_CONFLICT` and the server's content equals the document this tab sent, adopt the server's version silently and show no conflict dialog.
- **Save indicator**, always visible in the editor header, with exactly these states:
  - `Saved` (with a relative time on hover)
  - `Saving…`
  - `Unsaved changes` (briefly, during the debounce)
  - `Failed to save` (with the reason and a Retry button)
  - `Conflict` (see §6.3)
  - `Signed` (read-only)
- `beforeunload` warns when there are unsaved or failed changes.

### 6.2 Failed saves
- The editor **never** clears or reverts the user's text when a save fails.
- The message names the cause: offline or network error ("Can't reach the server, retrying…"), a 4xx (the server's message, for example "Caption is too long"), or a 5xx ("Server error, retrying…").
- Network errors and 5xx retry automatically with backoff (2 s, 4 s, 8 s … up to 30 s), plus a manual Retry. A 4xx doesn't auto-retry. The same document, but autosave stays on: the next edit triggers a new save. A 409 is the exception: autosave pauses until the user chooses in the conflict dialog (§6.3).
- Safety net: the last unsaved document is mirrored to `localStorage` per study. If it exists and is newer than the server version on load, offer "Restore unsaved changes from this browser?".
- To demo it, there's a dev and demo switch that makes the next save fail (for example the `?failSave=1` query flag, or a header the API honours only when `ALLOW_FAULT_INJECTION=true`). It lets reviewers "fail a save" without disconnecting.

### 6.3 Two tabs [DECIDED: optimistic versioning, 409, user chooses]
- Every save sends `baseVersion`. If another tab saved in between, the server returns **409 `VERSION_CONFLICT`** with its current document. Autosave **pauses** in this tab.
- A conflict dialog explains "This report was changed in another tab or window" and offers:
  - **Keep mine**: overwrite with this tab's version (re-sent with the server's current version as `baseVersion`).
  - **Use the other version**: load the server copy. This tab's text is first copied to the clipboard, with a note saying so.
- Nothing is overwritten without an explicit choice. Both tabs stay usable for reading.
- Optional nicety: a `BroadcastChannel` notice ("Opened in another tab") warns early. The server check is the real guarantee.
- If the other tab **signed** the report, the 409 is `REPORT_SIGNED`. The dialog then only offers "Load the signed report", and the local text is copied to the clipboard.

**Acceptance criteria (saving)**
- [ ] AC-S1: typing with no click on Save persists within about 2 s. The indicator goes Saving… then Saved.
- [ ] AC-S2: with the API failing (fault switch or offline), the indicator shows "Failed to save" plus the reason, the text stays, and it saves once the API is back.
- [ ] AC-S3: a reload restores content, formatting, figure positions and captions exactly.
- [ ] AC-S4: two tabs editing the same report end with a conflict dialog in the stale tab, never a silent overwrite (an API test covers the 409).

---

## 7. Signing [BRIEF + DECIDED: final, no q]

- The **Sign report** button sits in the editor header. Pending changes are saved first. A confirmation dialog shows "Sign as Dr. Demo Radiologist? A signed report can't be changed." and lists any open laterality warnings (§9).
- An empty report (no text) can't be signed (`422 REPORT_EMPTY`), and the button explains why.
- After signing: status `signed`, with `signedAt` and `signedBy` stored and shown in a banner. The editor becomes read-only (`editable: false`). Toolbar, figure controls, insert buttons and drag are hidden or disabled. Images can still be viewed and enlarged.
- **Amendments and addenda are out of scope.** A signed report is final. The README lists addenda as "next with another day".
- The server refuses `PUT` and `sign` on a signed report with **409 `REPORT_SIGNED`**.

**Acceptance criteria (signing)**
- [ ] AC-G1: signing shows the confirmation, and afterwards the worklist shows Signed.
- [ ] AC-G2: a signed report is read-only in the UI after a reload.
- [ ] AC-G3: a direct `PUT` to a signed report returns 409 `REPORT_SIGNED`, and the content in the database is unchanged (API test).

---

## 8. Engineering, tests and robustness [BRIEF]

- [ ] AC-X1: every read and write in the UI goes through `/api`. No data is hardcoded in the front end.
- [ ] AC-X2: the API returns the documented 4xx code for each of these, never a 500: malformed JSON, the wrong content type, a 2 MB body, 50-level nesting, an unknown node type, an extra property, a non-uuid id, an unknown study, a caption over 200 characters, an image from another study, a duplicate image, a negative or string `baseVersion`.
- [ ] AC-X3: data is in Postgres and survives an app restart or redeploy.

**Tests (minimum set)**
- API tests (Vitest + Fastify `app.inject` against a real Postgres): a save → read round-trip including figure position, a stale `baseVersion` returning 409, a signed report refusing a write, and a table-driven test over all the AC-X2 bad inputs.
- Unit: the document validator (depth, duplicates, unknown nodes), the autosave state machine (debounce, queued save, failure → retry → saved), and the laterality checker if chosen.
- Component (optional): the save indicator renders each state.
- CI runs all of them (§1.7).

---

## 9. Go further: one item, done well

**Chosen: Laterality check** [DECIDED]. History is the second pick, only if time remains

*What it is:* a deterministic, model-free check that catches left/right mistakes, which are a real class of radiology error. Examples:
- The study is "XR **LEFT** KNEE", but the findings say "**right** medial joint space narrowing".
- The findings mention "left" and the impression says "right" about the same finding.

*How it works:* a pure TypeScript function in `packages/shared`, `checkLaterality(study, doc) → Issue[]`. It tokenises the report text by section, with whole-word, case-insensitive matching of left/right/bilateral plus abbreviations ("L", "Rt"). It compares the result against `study.laterality` and checks Findings against Impression. It ignores negations it can safely detect ("no right-sided effusion") **[GUESS: keep the negation rules simple and document their limits]**.

*UX:* a non-blocking warnings panel under the editor ("⚠ 'right' in Findings, but this is a LEFT knee study"). Clicking a warning highlights the word in the text. It updates as the user types (debounced), and the warnings repeat in the sign confirmation.

*Why this one:* relatively quick solution, needs no API keys or cost, is very testable (table-driven unit tests), and shows product judgment about patient safety.

**Stretch, only if everything above is done and deployed:** one Playwright smoke test of the full flow (open → type → insert image → reload → sign), run in CI.

---

## 10. Out of scope
Login and users, amendments and addenda, image upload, DICOM, real patient data, comments, templates management, multi-report per study, offline mode, i18n.

## 11. Submission checklist [BRIEF]
- [ ] Deployed link works in a fresh incognito window with no setup.
- [ ] Repo is public (or shared), with the real commit history, **not squashed**, and `AGENTS.md` plus any agent instruction files committed.
- [ ] README, **one page at most**: how to run locally, decisions on the open points (§5.4 to §5.6, §5.1, §6.3, §2 and §3) and why, what was left out and what's next, how agents were used (the work split, verification, and one place where agent output was corrected or rejected). Keep notes for that last part *while building*.
- [ ] Final manual pass on the deployed app: reload, second tab, a failed save, bad input with curl, signing, a narrow window.
