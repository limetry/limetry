[**Limetry v1.2.135**](../../README.md)

***

[Limetry](../../README.md) / @limetry/mcp

# `@limetry/mcp`

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@limetry/mcp)](https://www.npmjs.com/package/@limetry/mcp)

MCP server for Limetry **agent action governance**: evaluate ActionIntents, record outcomes,
list privacy-safe audit events, and upsert action policies.

## Installs

| Surface | How |
| --- | --- |
| Local / Cursor / Claude Desktop | `npx -y @limetry/mcp` (stdio) |
| Hosted remote (Claude Connectors, ChatGPT, Gemini) | `https://mcp.limetry.org/mcp` (Streamable HTTP + OAuth) |
| Official MCP Registry | `io.github.limetry/mcp` |

## Get started (Cloud token)

New accounts sign up during setup; existing accounts sign in.

```bash
npm install -g @limetry/cli
limetry setup                                          # Opens limetry.com — sign up or sign in
limetry token create --name mcp --scopes policy:evaluate actions:record
```

Copy the printed secret into your MCP host as `LIMETRY_API_KEY` (stdio env) or
`Authorization: Bearer <token>` (remote custom connectors). Claude directory /
OAuth clients paste the same token on the consent page instead of setting a header.

## Quickstart (stdio)

1. Put the token from `limetry token create` in your MCP host as `LIMETRY_API_KEY`
   (Cloud API default `https://api.limetry.com`).
2. Run `npx -y @limetry/mcp` from the host configuration.
3. Ask the agent to call `limetry_evaluate` before irreversible tool calls; enforce deny in the loop.
4. Call `limetry_record_action` after execute/skip/block.

Self-hosted: set `LIMETRY_BASE_URL` to your node. Dev Cloud: `https://api.dev.limetry.com`.

## Remote MCP (Claude directory)

Public endpoint:

- Production: `https://mcp.limetry.org/mcp`
- Development: `https://mcp.dev.limetry.org/mcp`

The host root (`https://mcp.limetry.org/`) serves a Limetry-branded landing page with connect
instructions and a browser MCP playground (Bearer token → `tools/list` / `tools/call`).

Auth:

1. **OAuth (directory / Claude)** — Claude opens a consent page; paste a Limetry API token.
2. **Bearer API key** — custom connectors can send `Authorization: Bearer <LIMETRY_API_KEY>`.

Submit at [claude.ai/directory/manage](https://claude.ai/directory/manage) as an **MCP connector** once DNS is live.

Stack: Hono + `@modelcontextprotocol/server` v2 + `@modelcontextprotocol/hono` (Streamable HTTP).

### Local remote server

```bash
yarn workspace @limetry/mcp build
LIMETRY_MCP_PUBLIC_URL=http://127.0.0.1:3840 \
LIMETRY_MCP_OAUTH_SIGNING_SECRET=dev-secret \
LIMETRY_BASE_URL=http://localhost:3810 \
yarn workspace @limetry/mcp start:http
```

## Tools

| Tool | Purpose | Annotations |
| --- | --- | --- |
| `limetry_evaluate` | Allow / deny / wait + reasons + signed receipt | write |
| `limetry_record_action` | Scrubbed `action.recorded` event | write |
| `limetry_list_audit` | List recent privacy-safe audit rows | read-only |
| `limetry_upsert_policy` | Create/update ActionPolicy | destructive |
| `limetry_list_approvals` | List approvals | read-only |
| `limetry_resolve_approval` | Approve or deny | destructive |

> [!NOTE]
> Evaluate uses the **full** intent for policy matching. Audit stores a **privacy-safe record**
> (`audit_mode=minimal` by default). Do **not** put API keys, passwords, or chat transcripts in
> `metadata` / `details`. See [Data minimization](https://limetry.org/docs/server/data-minimization).

## Official MCP Registry

`package.json` includes `mcpName: "io.github.limetry/mcp"`. After publishing the npm package:

```bash
brew install mcp-publisher   # or download the release binary
cd packages/mcp
mcp-publisher login github
mcp-publisher publish
```

Org namespace publishing may require GitHub Actions OIDC (Owner role). See
[MCP Registry authentication](https://modelcontextprotocol.io/registry/authentication).

## Run from source

```bash
yarn build:sdk && yarn workspace @limetry/mcp build
node packages/mcp/dist/index.js
```

Cursor / Claude config example:

```json
{
  "mcpServers": {
    "limetry": {
      "command": "npx",
      "args": ["-y", "@limetry/mcp"],
      "env": {
        "LIMETRY_API_KEY": "paste-token-from-limetry-token-create",
        "LIMETRY_BASE_URL": "https://api.limetry.com"
      }
    }
  }
}
```

Stdio MCP server exposing Limetry policy evaluation, action recording, audit,
policy upsert, and approval tools (`@limetry/mcp`).

Requires `LIMETRY_API_KEY` (or `LIMETRY_BEARER_TOKEN`). Optional `LIMETRY_BASE_URL`
defaults via [resolveLimetryBaseUrl](../sdk/functions/resolveLimetryBaseUrl.md).

For the hosted remote endpoint see `http-server.ts` / `lambda.ts`.
Local HTTP: `yarn dev:mcp` / `limetry-mcp-http`.
