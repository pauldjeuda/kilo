FROM node:22-alpine AS construction
WORKDIR /kilo/server
COPY server/package*.json server/tsconfig.json ./
RUN npm ci
COPY partage ../partage
COPY server/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /kilo
COPY --from=construction --chown=node:node /kilo/server/node_modules ./node_modules
COPY --from=construction --chown=node:node /kilo/server/package.json ./
COPY --from=construction --chown=node:node /kilo/server/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/sante || exit 1
CMD ["node", "dist/main.js"]
