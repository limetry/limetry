[**Limetry v1.2.135**](../../README.md)

***

[Limetry](../../README.md) / @limetry/cli

# `@limetry/cli`

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/limetry/limetry/branch/main/graph/badge.svg?flag=cli)](https://codecov.io/gh/limetry/limetry/flag/cli)
[![npm](https://img.shields.io/npm/v/@limetry/cli)](https://www.npmjs.com/package/@limetry/cli)

Command-line tool for Limetry agent action governance: setup, policy apply, evaluate, approval, audit, and token management.

## Install

```bash
npm install -g @limetry/cli
```

Requires Node.js 20+. Bin name: `limetry`. (`yarn dlx @limetry/cli` / `pnpm dlx`
also work.)

## Get started (Cloud)

```bash
limetry setup          # or: limetry setup --yes
limetry doctor
```

Default target is **Limetry Cloud** (`https://api.limetry.com`). `setup --yes`
skips the Cloud/OSS and URL prompts. Setup opens [limetry.com](https://limetry.com)
for sign-in / sign-up; the CLI stores a short-lived access session and rotating
refresh token in `~/.limetry/config.json`. Bearer tokens are never placed in the
browser URL.

After sign-in the CLI offers to mint an agent token (or open
[app.limetry.com/app/tokens](https://app.limetry.com/app/tokens)). With `--yes`,
it prints the portal Tokens URL instead of prompting.

Mint a durable agent or CI token (shown once):

```bash
limetry token create --name agent --scopes policy:evaluate actions:record
```

Use that secret as `LIMETRY_API_KEY` in GitHub Actions, MCP hosts, or SDKs.
For the CLI session itself:

```bash
eval "$(limetry auth env)"
limetry auth status
limetry auth logout
```

Self-hosted / OSS: choose that option in `setup` and paste `LIMETRY_BEARER_TOKEN`
(or create a loopback browser token when the API runs on this machine with
`NODE_ENV=development` and no proxy in front of it).

## Policy, evaluate, approve

```bash
limetry policy apply --file policy.json
limetry eval --file intent.json
limetry approvals list
limetry approvals approve <approvalId> --reviewer you
limetry audit tail -n 20
```

## Tokens

```bash
limetry token create --name ci --scopes policy:evaluate actions:record
limetry token list
limetry token revoke <tokenId>
```

## License

MIT

Limetry CLI entrypoint (`\@limetry/cli`).

Registers Commander commands for setup, auth, policy, eval, approvals, audit,
and token management. Parses `process.argv` and exits via Commander.
