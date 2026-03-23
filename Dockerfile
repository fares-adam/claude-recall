FROM oven/bun:1 AS base
WORKDIR /app

# Install dependencies
COPY package.json bun.lock* ./
COPY packages/core/package.json ./packages/core/
COPY packages/worker/package.json ./packages/worker/
RUN bun install --frozen-lockfile

# Copy source
COPY packages/core ./packages/core
COPY packages/worker ./packages/worker

# Build worker
FROM base AS builder
RUN bun build packages/worker/src/index.ts \
  --outdir packages/worker/dist \
  --target bun

# Production image
FROM oven/bun:1-slim AS runner
WORKDIR /app

COPY --from=builder /app/packages/worker/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/core/src ./packages/core/src

# Data directory — mount a volume here in production
RUN mkdir -p /data
ENV RECALL_DATA_DIR=/data

# Port (override via env or recall config)
ENV RECALL_PORT=37800
EXPOSE 37800

CMD ["bun", "run", "dist/index.js"]
