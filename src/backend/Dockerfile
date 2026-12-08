# The tag moves: the digest makes two builds of a commit start from the same image.
FROM node:24-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS base
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS pnpm
RUN corepack enable && corepack install

FROM pnpm AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM pnpm AS dependencies
RUN pnpm install --prod --frozen-lockfile

FROM base
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    CHECKPOINT_DISABLE=1
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts/start.sh ./scripts/

# Last: it changes with every commit, and invalidates the layers that follow.
ARG APP_COMMIT=
ENV APP_COMMIT=${APP_COMMIT}

# The files belong to root: the application cannot rewrite its own code.
USER node
EXPOSE 4000
CMD ["sh", "scripts/start.sh"]
