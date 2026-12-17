FROM docker.m.daocloud.io/library/node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends wixl python3 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY build/icon.ico build/icon.ico
COPY package.json .
COPY packages/shared packages/shared
COPY packages/delivery packages/delivery
RUN mkdir -p node_modules/@masspec && ln -s /app/packages/shared node_modules/@masspec/shared && ln -s /app/packages/delivery node_modules/@masspec/delivery
COPY apps/server apps/server
COPY apps/admin-web/dist apps/admin-web/dist
COPY apps/client-desktop/dist/win-unpacked /opt/masspec-client
USER node
ENV MSL_HOST=0.0.0.0 MSL_STATE=/state/data MSL_SOURCE=/libraries MSL_CLIENT_DIR=/opt/masspec-client
CMD ["node", "apps/server/server.cjs"]
