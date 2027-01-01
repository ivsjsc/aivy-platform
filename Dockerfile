FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN npm ci --include=dev --no-audit --no-fund

COPY . .
RUN npm run build -w @aivy/contracts \
 && npm run build -w @aivy/web \
 && npm run build -w @aivy/api

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
COPY --from=build /app/apps/web/server.mjs apps/web/server.mjs
COPY --from=build /app/packages/contracts/dist packages/contracts/dist

EXPOSE 8080 8787
CMD ["npm", "run", "start", "-w", "@aivy/api"]
