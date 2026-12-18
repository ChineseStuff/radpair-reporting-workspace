# Development plan

Scope and acceptance criteria: [requirements.md](requirements.md). Guiding rule: **the simplest option that meets the baseline wins** (AGENTS.md, rule zero).

## 1. Phases

Time is agent-assisted build time. Two working days. Commit small steps inside every phase.

| # | Phase | Budget | Done when |
|---|---|---|---|
| 0 | Scaffold: pnpm workspace, TS configs, lint/format, Vitest, `docker-compose` db, CI workflow | 30 min | CI green on an empty test |
| 1 | DB + read API: Prisma schema, migration, seed (8-10 studies, images + CREDITS), `GET /health`, `/studies`, `/studies/:id`, error handler | 45 min | API tests for reads and 400/404 pass |
| 2 | **Walking skeleton deploy**: Dockerfile, Caddy, VPS, DNS. Worklist page reading the API | 45 min | `https://radpair.dovelaworks.com` lists studies |
| 3 | Write API: `PUT /report`, `POST /sign`, validator in `shared`, depth check, optimistic lock | 60 min | AC-X2 table test, 409 and signed tests pass |
| 4 | Worklist UI complete: status tabs, loading/empty/error states | 30 min | AC-W1 |
| 5 | Study page: viewer + lightbox, TipTap with toolbar and template, `keyImage` node (insert, drag, move, caption, remove, duplicate guard), narrow tabs | 2 h | AC-E1 to AC-E8 |
| 6 | Saving: `useAutosave`, save indicator, failure + retry, fault switch, conflict dialog, flush on navigation, signing | 1.5 h | AC-S1 to AC-S4, AC-W2/3, AC-G1 to G3 |
| 7 | Go further: `checkLaterality` + tests + warnings panel + sign dialog | 1.5 h | Table tests pass, panel works |
| 8 | Polish, README, final manual pass on the deployed app | 1 h | Spec §11 checklist done |

### Cut list (cut from the top when behind)
1. History (Go further, second pick)
2. Playwright smoke test
3. `localStorage` restore of unsaved changes
4. `BroadcastChannel` "open in another tab" notice
5. `GET /laterality` endpoint (the client runs the shared function)
6. Alt+↑/↓ shortcuts (buttons stay), lightbox zoom, worklist search
7. Highlighting the word from a laterality warning

Never cut: any [BRIEF] item, the API tests, the deploy.

## 2. Technical decisions

Stack choices (Fastify, Prisma, Postgres, TipTap, VPS) are argued in requirements §1. These are the implementation-level choices.

### 2.1 Repository layout
| Option | Pros | Cons |
|---|---|---|
| **pnpm workspace: `apps/web`, `apps/api`, `packages/shared` (chosen)** | Zod schemas and the laterality check shared, no drift. Clear ownership for agents. | Workspace config and TS project setup to get right once. |
| Single package, one `src/` | Least config. | Server and client code mixed; harder build for the SPA vs server. |
| Turborepo / Nx | Caching, task graph. | Over-engineering for 3 packages. Rejected. |

### 2.2 Server state on the client
| Option | Pros | Cons |
|---|---|---|
| **TanStack Query for reads + plain `fetch` for saves (chosen)** | Loading/error/retry states and cache invalidation for free. Saves stay in one explicit hook that is easy to understand and follow. | Two styles of data access, but save process has their own rules that useMutations does not have, (e.g Coalescing, excluded retries cases, versioning) . |
| TanStack Query for everything | One style. | Autosave queueing and 409 handling fight mutation semantics. |
| Redux Toolkit / Zustand | Experience in this field | Not needed: no shared client state beyond the editor. Rejected. |

### 2.3 Autosave
| Option | Pros | Cons |
|---|---|---|
| **Custom `useAutosave` hook, small explicit state machine** | Each state maps 1:1 to the indicator. Fully unit-testable with fake timers. | several lines to write and test, But autosave rpocess has several rules that validate and justify the abstraction.  |

### 2.4 Where key images live
| Option | Pros | Cons |
|---|---|---|
| **Inside the TipTap JSON as `keyImage` nodes (chosen)** | Position is exact by construction; reload restores it; one write per save. | Server must validate the document deeply. |
| Separate `key_images` table with an anchor/position | Queryable. | Positions drift from text on every edit. Rejected. |

### 2.5 Two-tab safety
| Option | Pros | Cons |
|---|---|---|
| **Optimistic version + 409 + user chooses (chosen)** | Server-enforced, simple SQL, no silent overwrite. | User sees a dialog on real conflicts. |
| Tab lock / leases | No conflicts. | Older tabs unusable; stale locks. User Rejected. |
| Real-time merge (Yjs/CRDT) | Best UX. | Days of work. User Rejected. |

### 2.6 Styling and components
| Option | Pros | Cons |
|---|---|---|
| **Tailwind 4 tokens + shadcn/ui (Radix variant) in `ui/` (chosen)** | Accessible dialogs/tabs/toasts; components copied into the repo as our own code, so full visual control; polished defaults fast. | needs to be re-tokened with our palette and dark viewer (check laterr if we can inglude dark theme). |
| shadcn/ui on Base UI | Newer primitives, same look. | Younger ecosystem |
| MUI / Mantine | Everything included, fast. | TOO Generic look |
| Plain CSS modules | No dependencies. | Must build focus traps, toasts, tabs by hand. |

### 2.7 Tests
| Option | Pros | Cons |
|---|---|---|
| **Vitest + `app.inject` + real Postgres (chosen)** | Fast, no HTTP port, tests real SQL and the optimistic lock. | Needs Postgres locally (compose) and in CI (service). |

### 2.8 Lint and format
| Option | Pros | Cons |
|---|---|---|
| **oxlint + oxfmt (chosen)** | very fast, near-zero config. | Fewer rules than ESLint plugins (fine here). |
| ESLint + Prettier | Most common. | More config and plugins. |

### 2.9 Deploy pipeline
| Option | Pros | Cons |
|---|---|---|
| **CI tests on GitHub Actions, manual deploy over SSH (chosen)** | Nothing secret in CI; one command on the VPS. | One manual step per deploy. |
| Actions deploys over SSH on push to `main` | Hands-off. | Add only if time remains. |

### 2.10 Migrations and seed on start
| Option | Pros | Cons |
|---|---|---|
| **`prisma migrate deploy` + seed-if-empty in the container entrypoint (chosen)** | Reviewers always see data; redeploy is one command. | Seed logic must be idempotent. |
| Manual migrate/seed | Explicit. | Easy to forget on the VPS. |

## 3. Risks
| Risk | Mitigation |
|---|---|
| TipTap drag/drop and node views take longer than planned | Insert button + ↑/↓ first (they meet the brief); drag second. |
| VPS ports held by old Traefik | Deploy in phase 2; check `ss -tlnp` first. |
| Autosave race bugs | State machine with unit tests before wiring to the UI. |
| Image licences | Only CC0/PD/CC BY Wikimedia files, logged in `CREDITS.md`. |
