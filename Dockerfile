FROM node:20-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build \
  && npm prune --omit=dev --legacy-peer-deps

FROM node:20-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=5000

WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/migrations ./migrations

USER node
EXPOSE 5000
CMD ["node", "dist/index.cjs"]
