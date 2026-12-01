FROM node:22-alpine AS builder
WORKDIR /app
COPY build.mjs ./
COPY src ./src
RUN node build.mjs

FROM node:22-alpine AS runtime
WORKDIR /app
COPY server ./server
COPY --from=builder /app/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
CMD ["node", "--disable-warning=ExperimentalWarning", "server/server.mjs"]
