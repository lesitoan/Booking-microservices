FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api-gateway/package.json ./apps/api-gateway/package.json
COPY apps/identity/package.json ./apps/identity/package.json
COPY apps/inventory/package.json ./apps/inventory/package.json
COPY apps/booking/package.json ./apps/booking/package.json
COPY apps/payment/package.json ./apps/payment/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/technical/package.json ./packages/technical/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/apps ./apps
USER node
