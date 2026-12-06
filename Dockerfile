# Imagem do servidor Colyseus (shared + server) para Fly.io, Render (Docker) ou uso local.
# Build:  docker build -t spritebreach-server .
# Rodar:  docker run -p 2567:2567 spritebreach-server

FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --workspace=shared --workspace=server --include-workspace-root

COPY shared shared
COPY server server
RUN npm run build --workspace=shared && npm run build --workspace=server

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=2567

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --workspace=shared --workspace=server --include-workspace-root \
  && npm cache clean --force

COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/server/dist server/dist

EXPOSE 2567
USER node
CMD ["node", "server/dist/index.js"]
