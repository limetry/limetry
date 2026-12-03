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

## Quickstart (stdio)

1. Run `npx -y @limetry/mcp` from your MCP host configuration.
2. Point the MCP host at the published package with `LIMETRY_API_KEY` and optional `LIMETRY_BASE_URL`.
3. Ask the agent to call `limetry_evaluate` before irreversible tool calls; enforce deny in the loop.
4. Call `limetry_record_action` after execute/skip/block.

Hosted API origins: `https://api.limetry.com` (Cloud) or `https://api.limetry.org` (OSS).
Development: `https://api.dev.limetry.com` / `https://api.dev.limetry.org`.

## Remote MCP (Claude directory)

Public endpoint:

- Production: `https://mcp.limetry.org/mcp`
- Development: `https://mcp.dev.limetry.org/mcp`

Auth:

1. **OAuth (directory / Claude)** — Claude opens a consent page; paste a Limetry API token.
2. **Bearer API key** — custom connectors can send `Authorization: Bearer <LIMETRY_API_KEY>`.

Submit at [claude.ai/directory/manage](https://claude.ai/directory/manage) as an **MCP connector** once DNS is live.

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
        "LIMETRY_API_KEY": "your-bearer-token",
        "LIMETRY_BASE_URL": "https://api.limetry.org"
      }
    }
  }
}
```
