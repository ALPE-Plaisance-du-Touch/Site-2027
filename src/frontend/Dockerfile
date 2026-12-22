# The tag moves: the digest makes two builds of a commit start from the same image.
FROM node:24-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS base
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && corepack install && pnpm install --frozen-lockfile
COPY . .

# Next.js writes these into its output: an image belongs to one environment.
ARG BACKEND_URL
ARG BASE_URL
ARG ALLOW_INDEXING=false
ARG UMAMI_URL
ENV BACKEND_URL=${BACKEND_URL} \
    UMAMI_URL=${UMAMI_URL} \
    BASE_URL=${BASE_URL} \
    ALLOW_INDEXING=${ALLOW_INDEXING} \
    BUILD_STANDALONE=true \
    NEXT_TELEMETRY_DISABLED=1
# Without them the site would silently call itself instead of its backend.
RUN : "${BACKEND_URL:?is required}" "${BASE_URL:?is required}"
RUN pnpm build

FROM base
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# The files belong to root, except the cache of resized images.
RUN install -d -o node -g node .next/cache

USER node
EXPOSE 3000
CMD ["node", "server.js"]
