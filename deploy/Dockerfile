FROM docker.m.daocloud.io/library/node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends wixl python3 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY build/icon.ico build/icon.ico
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/package.json
COPY packages/delivery/package.json packages/delivery/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --workspace @masspec/server --omit=dev --ignore-scripts --no-audit --no-fund
COPY packages/shared packages/shared
COPY packages/delivery packages/delivery
COPY apps/server apps/server
COPY apps/admin-web/dist apps/admin-web/dist
COPY apps/client-desktop/dist/win-unpacked /opt/masspec-client
USER node
ENV MSL_HOST=0.0.0.0 MSL_STATE=/state/data MSL_SOURCE=/libraries MSL_CLIENT_DIR=/opt/masspec-client
CMD ["node", "apps/server/server.cjs"]
