# syntax=docker/dockerfile:1

# Stage 1: install workspace dependencies and build the standalone bundle
FROM node:24-slim AS build

WORKDIR /avandar

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN corepack enable && corepack install

COPY packages packages
COPY apps/job-server/package.json apps/job-server/package.json
RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json tsconfig.node.json tsconfig.app.json ./
COPY shared shared
COPY apps/job-server apps/job-server
RUN pnpm --filter @avandar/job-server build

# Stage 2: run the bundled server with no runtime node_modules
FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8790

# The git commit this image was built from. Pass it with
# `--build-arg AVA_CODE_VERSION=$(git rev-parse HEAD)`.
ARG AVA_CODE_VERSION=unknown
ENV AVA_CODE_VERSION=${AVA_CODE_VERSION}
LABEL org.opencontainers.image.revision="${AVA_CODE_VERSION}"

COPY --from=build /avandar/apps/job-server/dist ./dist

USER node

EXPOSE 8790

CMD ["node", "--enable-source-maps", "dist/index.cjs"]
