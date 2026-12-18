# Agent guide: Docker, CI, deploy

Spec: requirements §1.6, §1.7. Ask User before changing any of this once it works.

## Shape
- `Dockerfile` (multi-stage): build `packages/shared`, `apps/web`, `apps/api`; the runtime image runs the API, which also serves the built SPA and `/images`. On start: `prisma migrate deploy`, then seed only if `studies` is empty, then start.
- `docker-compose.yml`: `db` (postgres:16, named volume), `app`, `caddy` (ports 80/443, `Caddyfile` with `radpair.dovelaworks.com { reverse_proxy app:3000 }`). Locally, `docker compose up` works without Caddy TLS via an override or `localhost` site.
- Secrets (`DATABASE_URL`, `POSTGRES_PASSWORD`) come from `.env` on the VPS, never from git. Commit `.env.example`.

## CI (GitHub Actions)
- One workflow on push and PR: install, typecheck, lint, test (with a `postgres:16` service), build. Deploy is manual (`ssh` + `git pull && docker compose up -d --build`) unless User asks for automated deploy.

## VPS
- Before the first deploy, check `docker ps` and `ss -tlnp` for some service holding 80/443. Ask User before removing anything on the VPS.
- Cloudflare DNS record for `radpair` is DNS only so Caddy can get the certificate.
- After each deploy, check `/api/health` and the main flow in a private window.
