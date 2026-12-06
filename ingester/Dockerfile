FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build /app/dist ./dist
COPY package.json ./
COPY replay ./replay

ENTRYPOINT ["node", "dist/cli.js"]
CMD ["poll"]
