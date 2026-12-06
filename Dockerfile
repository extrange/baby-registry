# syntax=docker/dockerfile:1

FROM node:24-alpine AS build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
ARG VITE_PUBLIC_SITE_URL=https://cherishwish.com
ENV VITE_PUBLIC_SITE_URL=$VITE_PUBLIC_SITE_URL
COPY client/vite.config.mjs client/index.html ./
COPY client/public ./public
COPY client/src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
# The base image already ships a `node` user at uid/gid 1000 — matching the
# host uid keeps bind-mounted data/ & uploads/ writable.
RUN mkdir -p /app/server/data /app/server/uploads && chown -R node:node /app
COPY --chown=node:node server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev
COPY --chown=node:node --from=build /app/client/dist ./client/dist
COPY --chown=node:node server/src ./server/src
COPY --chown=node:node server/migrations ./server/migrations
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server/src/server.mjs"]
