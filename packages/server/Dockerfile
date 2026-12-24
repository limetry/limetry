# syntax=docker/dockerfile:1

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS runtime

WORKDIR /app

RUN npm install -g --ignore-scripts corepack@0.37.0 \
  && corepack enable \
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

# Set after the build: yarn needs devDependencies to compile the workspaces.
ENV NODE_ENV=production

# Default SQLite location (~/.limetry). A named volume mounted here inherits this owner.
RUN install -d -o node -g node -m 700 /home/node/.limetry

USER node

EXPOSE 3810

CMD ["node", "packages/server/dist/index.js"]
