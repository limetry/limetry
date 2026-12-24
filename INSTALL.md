# Installing Limetry

This page covers every supported way to install the Limetry CLI, SDK, MCP server, and governance
server — plus the roadmap for distribution channels that are planned but not yet live. We only list a
channel as "available" when it actually works today.

## TL;DR by Role

| You are a… | Install this | How |
| --- | --- | --- |
| Agent developer (TypeScript) | `@limetry/sdk` | `npm install @limetry/sdk` |
| Agent developer (Python) | `limetry` | `pip install limetry` |
| Terminal user (npm) | `@limetry/cli` | `npm install -g @limetry/cli` |
| Terminal user (Homebrew) | `limetry` | `brew install limetry/tap/limetry` |
| MCP user (Claude/Cursor) | `@limetry/mcp` | `npx -y @limetry/mcp` |
| Operator (self-hosting) | `@limetry/server` | From source or Docker (`packages/server/Dockerfile`) |

## Channel Status

| Channel | Status | Notes |
| --- | --- | --- |
| Source checkout (all platforms) | **Available** | Yarn Berry 4.13 is required for repository development |
| npm / npx | **Published** | Install published packages directly; releases use `.github/workflows/publish-npm.yml` |
| PyPI | **Published** | `pip install limetry`; releases use `.github/workflows/publish-pypi.yml` |
| conda-forge | **Published** | `conda install -c conda-forge limetry` (after first PyPI release; see `packages/sdk-python/conda-forge/`) |
| Docker (server) | **Available** | `packages/server/Dockerfile` |
| Homebrew (macOS / Linuxbrew) | **Available** | `brew install limetry/tap/limetry` via [`limetry/homebrew-tap`](https://github.com/limetry/homebrew-tap) |
| Standalone binaries (GitHub Releases) | Planned — next | Node SEA multi-arch builds |
| winget / Scoop / Chocolatey (Windows) | Planned | Requires release binaries first |
| deb / rpm (Linux) | Planned | Based on demand, after binaries |
| macOS DMG, Windows MSI, AppImage, Snap | Not planned | Limetry's CLI is a terminal tool; desktop-app installers do not fit. Package managers above cover every platform |
| iOS / Android native apps | Not planned here | Use the web dashboard and HTTP API from mobile; native approval apps are part of the separate commercial offering |

## Install the published packages

These commands install published packages, so use npm, Yarn, or pnpm according
to your project. The examples use npm; `yarn add` and `pnpm add` are equivalent.
For an MCP host, `npx` can be replaced with `yarn dlx` or `pnpm dlx`.

```bash
npm install -g @limetry/cli
# or: brew install limetry/tap/limetry
npm install @limetry/sdk
npx -y @limetry/mcp
pip install limetry
```

### Homebrew (macOS / Linuxbrew)

```bash
brew install limetry/tap/limetry
brew upgrade limetry
limetry --version
```

The formula lives in [`limetry/homebrew-tap`](https://github.com/limetry/homebrew-tap)
and installs the published `@limetry/cli` npm package. A bare
`brew install limetry` (no tap path) needs acceptance into
[homebrew-core](https://github.com/Homebrew/homebrew-core), which requires
Homebrew's [notability](https://docs.brew.sh/Acceptable-Formulae) bar
(typically ≥75 GitHub stars). Until then, use the tap above.

If Homebrew asks you to trust the tap first (newer Homebrew tap-trust rules):

```bash
brew trust limetry/tap
brew install limetry/tap/limetry
```

For an adapter, install only what you use:

```bash
npm install @limetry/ci @limetry/sql @limetry/shopify
```

Python agents:

```bash
pip install limetry
# or
conda install -c conda-forge limetry
```

## Build from Source (Secondary)

Clone and build from source when developing Limetry itself, testing unreleased
changes, or running a fully local governance server.

### Prerequisites

| Tool | Version | Install |
| --- | --- | --- |
| Node.js | 20+ | [nodejs.org](https://nodejs.org/) or your package manager |
| Yarn Berry | 4.13.0, supplied by the repository | Enable it with Corepack before installing |

The cloned repository is a Yarn Berry workspace. Do not run `npm install`,
`pnpm install`, or Yarn Classic in the checkout: the repository uses Yarn
workspace protocols, resolutions, package extensions, and the committed
`yarn.lock`. Do not commit another package manager's lockfile.

### macOS and Linux

```bash
git clone https://github.com/limetry/limetry.git
cd limetry
```

Enable Corepack, install with the repository's pinned Yarn version, and run the
workspace scripts through Yarn:

```bash
corepack enable
yarn install
yarn build:sdk
yarn build:preflight
yarn build:server
yarn build:cli
```

Run the CLI:

```bash
node packages/cli/dist/index.js --help
```

### Windows

Limetry builds on Windows with Node.js 20+ and Yarn Berry 4.13. Use PowerShell
or Git Bash:

```powershell
git clone https://github.com/limetry/limetry.git
cd limetry
```

Then install and build with the repository's Yarn workspace:

```powershell
corepack enable
yarn install
yarn build:sdk
yarn build:preflight
yarn build:server
yarn build:cli
node packages\cli\dist\index.js --help
```

Windows Subsystem for Linux (WSL2) is also fully supported via the Linux instructions.

### Mobile (iOS / Android)

The CLI and SDK are not mobile apps. From a phone or tablet you can:

- Reach any self-hosted Limetry server's HTTP API (it is plain HTTPS + JSON).
- Use the web dashboard of the separately offered managed product.
- On Android, run the CLI under [Termux](https://termux.dev/) with Node.js 20+ (community-supported,
  not part of CI).

## npm publishing

The public npm packages are `@limetry/sdk`, `@limetry/cli`, `@limetry/mcp`,
`@limetry/preflight`, `@limetry/ci`, `@limetry/shopify`, `@limetry/sql`, and
`@limetry/ui`. All are published at the same version from one release tag.

### Publish from a clean checkout (maintainers)

Requires a clean `main` or `master` checkout pushed to `origin`, and npm Trusted
Publishing configured for each package. Do not add an npm write token or
`NPM_TOKEN` GitHub Actions secret. Every release command pushes one immutable
`v<root-version>` tag; that tag triggers the shared GitHub Actions workflow and
publishes every package, whether its source changed or not.

```bash
# From limetry-workspace/ (not this repo)
yarn release
# or: yarn release:aws
```

Releases are orchestrated only from the private **limetry-workspace** parent.
Publishing itself is performed by npm Trusted Publishing in GitHub Actions;
maintainers do not need an npm token locally.

For a failed/partial publish, run **Actions → Build and publish all @limetry
packages → Run workflow** on `main`. Package versions already present on npm are
skipped; the workflow retries the remaining packages with the same version.

The workflow builds and tests packages, then publishes them with GitHub OIDC.
npm requires Node 22.14+ and npm 11.5.1+ for Trusted Publishing; the workflow
uses Node 24 and npm 11.5.1. npm generates provenance automatically. Release
versions are stable semver (`1.2.42`) in the root manifest and in every
publishable package.json on `main`, with `@limetry/*` dependencies as `^semver`
(updated by parent `yarn sync-version` / align). Feature-branch deploys use an
ephemeral `next-patch-beta.N` and do not change those committed versions. Local
maintainer publish:

```bash
yarn publish:cli
# or: yarn publish:all  (builds, then publishes in dependency order)
```

### Configure Trusted Publishing on npmjs.com

For every package above, open **Package settings → Trusted publishing** and add
a GitHub Actions publisher with organization/user `limetry`, repository `limetry`,
no Environment name, and permission for direct `npm publish`. Configure the
workflow filename `publish-npm.yml` (filename only) for all eight packages. If
you previously added trusted publishers for the separate package workflows,
remove those entries and recreate them with this shared workflow filename.

After verifying a successful publish, revoke the old npm automation token. You
can then enable **Require two-factor authentication and disallow tokens** in npm
publishing access settings. Package metadata must retain the repository URL
`https://github.com/limetry/limetry.git` for npm to validate the publisher.

### Install from npm

```bash
npm install -g @limetry/cli
npx -y @limetry/cli setup

npm install @limetry/sdk

npx -y @limetry/mcp
```

Use the source instructions above only when you are developing the repository itself.

## Docker (Server)

Build and run the governance server without a local Node toolchain:

```bash
docker build -f packages/server/Dockerfile -t limetry-server .
docker run --rm -p 3810:3810 \
  -e LIMETRY_BEARER_TOKEN="$(openssl rand -hex 32)" \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e DECISION_HMAC_SECRET="$(openssl rand -hex 32)" \
  -e USE_POSTGRES_STORE=true \
  -e DATABASE_URL=postgresql://... \
  limetry-server
```

The image runs as the non-root `node` user with `NODE_ENV=production`, which
requires Postgres. Keep the generated secrets in your secret manager so they
survive a restart.

To try it on one machine with SQLite, set `NODE_ENV=development` and publish the
port on loopback only:

```bash
export LIMETRY_BEARER_TOKEN="$(openssl rand -hex 32)"
docker run --rm -p 127.0.0.1:3810:3810 \
  -e NODE_ENV=development \
  -e LIMETRY_BEARER_TOKEN \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -v limetry-data:/home/node/.limetry \
  limetry-server
```

The database lives in `/home/node/.limetry`. A bind mount there must be writable
by uid 1000. `limetry setup` cannot create a browser token for a container; paste
`LIMETRY_BEARER_TOKEN` instead.

Never put a server in development mode behind a proxy or tunnel, or expose it to a
network. It accepts placeholder secrets and can create admin tokens for local
clients, and it cannot always tell a proxy on the same machine from a local client.

The image contains the TypeScript server and its compiled dependencies; it does
not require Rust or a separate native library. See [USAGE.md](USAGE.md),
`.env.example`, and `.env.production.example` for production environment
requirements (`USE_POSTGRES_STORE=true`, unique `JWT_SECRET` / `LIMETRY_BEARER_TOKEN` /
`DECISION_HMAC_SECRET`, and a non-loopback `DATABASE_URL`). Pulumi injects those keys from stack
secrets — see the Core Pulumi project in
[limetry-enterprise/packages/infra](https://github.com/limetry/limetry-enterprise)
(`projects/core`). AWS deploys run from **limetry-workspace** with
`yarn release:aws` or `yarn deploy:aws` (which call enterprise `deploy:infra:*`).

## Distribution Roadmap

1. **GitHub Release binaries** — self-contained CLI executables (macOS arm64/x64, Linux arm64/x64,
   Windows x64) built with Node SEA.
2. **homebrew-core** — submit once notability clears so users can run plain `brew install limetry`.
3. **Windows package managers** — winget and Scoop manifests referencing the release binaries.
4. **Linux packages** — deb/rpm via nfpm if operator demand warrants it.

Each channel is added to this page — and only to this page — when it actually works.
