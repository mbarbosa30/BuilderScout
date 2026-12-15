# Production image for Express + Vite SPA (Fly / Containers / any Node host).
# Multi-stage: build with full deps on Node 22, runtime installs production deps only.
# wrangler is a devDependency so it is not installed in the runtime image.

FROM node:22-bookworm-slim AS build

WORKDIR /app

# Resilience against transient registry / Depot network drops during npm ci.
RUN npm config set fetch-retries 5 \
  && npm config set fetch-retry-mintimeout 20000 \
  && npm config set fetch-retry-maxtimeout 120000 \
  && npm config set fetch-timeout 300000

COPY package.json package-lock.json ./
# Lockfile may still point at Replit's private npm proxy — rewrite only the
# copied lockfile so installs work outside Replit.
RUN sed -i \
      -e 's#http://package-firewall.replit.internal/npm/#https://registry.npmjs.org/#g' \
      -e 's#https://package-firewall.replit.internal/npm/#https://registry.npmjs.org/#g' \
      package-lock.json \
  && npm ci --legacy-peer-deps

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/* \
  && npm config set fetch-retries 5 \
  && npm config set fetch-retry-mintimeout 20000 \
  && npm config set fetch-retry-maxtimeout 120000 \
  && npm config set fetch-timeout 300000

COPY package.json package-lock.json ./
RUN sed -i \
      -e 's#http://package-firewall.replit.internal/npm/#https://registry.npmjs.org/#g' \
      -e 's#https://package-firewall.replit.internal/npm/#https://registry.npmjs.org/#g' \
      package-lock.json \
  && npm ci --omit=dev --legacy-peer-deps \
  && npm cache clean --force

COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/migrations ./migrations

RUN chown -R node:node /app
USER node
EXPOSE 8080

# Process liveness only (no DB). Fly http_service.checks use the same path.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

CMD ["node", "dist/index.cjs"]
