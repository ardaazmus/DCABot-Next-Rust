# ==========================================
# DCABOT — Multi-Stage Production Dockerfile
# Stage 1: Rust Core Engine Builder
# Stage 2: Next.js Frontend Builder
# Stage 3: Minimal Production Runtime
# ==========================================

# --- Stage 1: Rust Engine ---
# Builder'ın rustc sürümü mini-services/dca-core/rust-toolchain.toml ile aynı
# olmalı (CI'ın test ettiği derleyici budur). Geçmiş: sabit rust:1.85 eski
# kalmıştı (uuid 1.28 >= 1.89, icu 2.x >= 1.88 ister) ve `docker build` kırıldı;
# ardından "slim-bookworm" kayan etiketine geçildi — o da her derlemede başka
# bir stable çekebiliyordu. Etiket burada açıkça sabitlenir; toolchain'i
# yükseltmek için rust-toolchain.toml ve bu satır birlikte değişir.
FROM rust:1.99.1-slim-bookworm AS rust-builder
WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    sqlite3 \
    libsqlite3-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY mini-services/dca-core /build/mini-services/dca-core
WORKDIR /build/mini-services/dca-core

# Derleyici bu imajın etiketiyle sabitlenir; rust-toolchain.toml yok sayılır.
# Aksi halde rustup her derlemede kanalı ağdan senkronlar ve builder'da
# gereksiz clippy bileşenini indirir. (Yalnız linux/amd64 hedefi.)
ENV RUSTUP_TOOLCHAIN=1.99.1-x86_64-unknown-linux-gnu

# Kilit: imajın gerçek rustc sürümü rust-toolchain.toml ile aynı olmalı.
# Toolchain yükseltilip bu dosyadaki etiket unutulursa derleme burada açıkça
# kırılır (yoksa CI'ın test ettiği derleyici ile imajın derlediği derleyici
# ayrışır). Sürüm proxy üzerinden değil kurulu toolchain'in ikilisinden
# okunur: RUSTUP_TOOLCHAIN olmadan rustup toml'u okur ve eksik sürümü
# kendiliğinden indirirdi — kilit o zaman sahte "eşleşti" verirdi (ölçüldü).
RUN ACTUAL_RUSTC="$(rustup run "${RUSTUP_TOOLCHAIN}" rustc --version | awk '{print $2}')" \
    && TOML_CHANNEL="$(sed -n 's/^channel *= *"\([^"]*\)".*/\1/p' rust-toolchain.toml)" \
    && echo "image rustc=${ACTUAL_RUSTC} rust-toolchain.toml=${TOML_CHANNEL}" \
    && { [ "${ACTUAL_RUSTC}" = "${TOML_CHANNEL}" ] \
         || { echo "ERROR: Dockerfile Rust surumu (${ACTUAL_RUSTC}) ile rust-toolchain.toml (${TOML_CHANNEL}) uyusmuyor"; exit 1; }; }

# --locked: imaj CI'ın sınadığı Cargo.lock çözümüyle derlenir; derleme sırasında
# bağımlılık çözümü sessizce değişemez.
RUN cargo build --release --locked --bin dca_server

# --- Stage 2: Next.js Web UI ---
FROM node:22-bookworm-slim AS node-builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
ENV NODE_ENV=production
RUN npm run build

# --- Stage 3: Production Runner ---
# Faz 28 (P1-5): Debian apt-node 18 yerine node:22-bookworm-slim — runner
# Node sürümü builder ile aynı major, güvenlik yamaları node imajından gelir.
# (rusqlite "bundled" derlendiği için libsqlite3-0 gerekmez.)
FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

# Faz 28 (P1-6): non-root — uygulama ayrıcalıksız kullanıcıyla koşar.
# Denetim 2026-12-30: `-r` (sistem hesabı) uid 10001 > SYS_UID_MAX(999) ile uyarı veriyordu;
# uid/gid 10001 korunur (CI `uid=10001(dca)` doğrulaması), kabuk nologin.
RUN groupadd -g 10001 dca && useradd -m -u 10001 -g dca -s /usr/sbin/nologin dca

ENV NODE_ENV=production
ENV DCA_LOCAL_RUN=0
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Directories for persistence
RUN mkdir -p /app/data /app/secrets /app/logs && chown -R dca:dca /app

# Copy Rust Engine
COPY --from=rust-builder /build/mini-services/dca-core/target/release/dca_server /app/dca_server
RUN chmod +x /app/dca_server

# Copy Next.js Standalone Distribution
COPY --from=node-builder /app/.next/standalone /app/
COPY --from=node-builder /app/.next/static /app/.next/static
COPY --from=node-builder /app/public /app/public

# Copy Supervisor Entrypoint
COPY scripts/docker-entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

# Faz 28 (P1-6): tüm koşum dosyaları dca sahipliğinde; şalter kapanır.
USER dca

EXPOSE 3000 3002

VOLUME ["/app/data", "/app/secrets"]

ENTRYPOINT ["/app/entrypoint.sh"]
