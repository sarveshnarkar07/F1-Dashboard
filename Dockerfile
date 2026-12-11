# syntax=docker/dockerfile:1.7

# --- Web: build the SPA (consumes packages/bindings) -------------------------
FROM node:22-bookworm-slim AS web
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.24.0 --activate
COPY packages/bindings /repo/packages/bindings
WORKDIR /repo/apps/web
COPY apps/web/package.json apps/web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/web ./
RUN pnpm build

# --- API: release binary -----------------------------------------------------
FROM rust:1.90-bookworm AS api
WORKDIR /repo
COPY Cargo.toml Cargo.lock ./
COPY apps/api ./apps/api
RUN cargo build --release -p f1-api

# --- Runtime: one process serves / and /api/v1 -------------------------------
FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home app

WORKDIR /app
COPY --from=api --chown=app:app /repo/target/release/f1-api /usr/local/bin/f1-api
COPY --from=web --chown=app:app /repo/apps/web/dist ./web/dist

ENV F1_HOST=0.0.0.0 \
    F1_WEB_DIST=/app/web/dist \
    F1_CACHE_DIR=/tmp/f1-cache \
    RUST_LOG=f1_api=info,tower_http=info

USER app
EXPOSE 8787
CMD ["/usr/local/bin/f1-api"]
