# syntax=docker/dockerfile:1

# ---- SPA ----
FROM node:24-slim AS build
RUN npm install -g pnpm@12.8.1
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @radpair/web build

# ---- runtime: production dependencies, API source, built SPA ----
FROM node:24-slim AS runtime
RUN npm install -g pnpm@12.8.1
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

COPY apps/web/package.json ./apps/web/package.json
RUN pnpm install --frozen-lockfile --prod --filter @radpair/api...

COPY --from=build /app/apps/web/dist ./apps/web/dist
RUN chmod -R a+rX /app

ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST_DIR=/app/apps/web/dist
USER node
WORKDIR /app/apps/api
EXPOSE 3000

CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node prisma/seed.ts && node src/server.ts"]
