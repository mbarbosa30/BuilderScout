# Production image for Express + Vite SPA (Fly / Containers / any Node host).
# Multi-stage: build on Node 20, run as non-root. Does not change Replit publish.

FROM node:20-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
# The workspace lockfile points at Replit's private package proxy. Rewrite only
# the copied lockfile so this image can install the same pinned packages outside
# Replit; the project lockfile itself remains unchanged.
RUN sed -i 's#http://package-firewall.replit.internal/npm/#https://registry.npmjs.org/#g' package-lock.json \
  && npm ci --legacy-peer-deps

COPY . .
RUN npm run build \
  && npm prune --omit=dev --legacy-peer-deps

FROM node:20-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=5000

WORKDIR /app

# Minimal runtime OS deps for health/diagnostics (curl used by optional HEALTHCHECK).
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/migrations ./migrations

USER node
EXPOSE 5000

# Liveness only — returns 503 if Postgres is down (intentional for orchestrators).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

CMD ["node", "dist/index.cjs"]
