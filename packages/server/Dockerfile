# syntax=docker/dockerfile:1

FROM node:22-slim AS runtime

WORKDIR /app

RUN corepack enable \
  && apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json yarn.lock .yarnrc.yml ./
COPY tsconfig.json build-info.json ./
COPY .yarn ./.yarn
COPY scripts ./scripts
COPY packages ./packages
COPY examples ./examples
RUN yarn install --immutable

RUN yarn build:sdk && yarn build:evaluate && yarn build:preflight && yarn build:server

EXPOSE 3810

CMD ["node", "packages/server/dist/index.js"]
