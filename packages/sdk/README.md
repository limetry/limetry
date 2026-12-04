# `@limetry/sdk`

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/limetry/limetry/branch/main/graph/badge.svg?flag=sdk)](https://codecov.io/gh/limetry/limetry/flag/sdk)
[![npm](https://img.shields.io/npm/v/@limetry/sdk)](https://www.npmjs.com/package/@limetry/sdk)

TypeScript SDK for Limetry agent action governance. Evaluate an action before it runs, then record a privacy-safe audit of what happened.

For Python agent loops, use [`limetry`](../sdk-python) (`pip install limetry`).

## Install

```bash
npm install @limetry/sdk
```

This installs the published package, so `npm install`, `yarn add`, and
`pnpm add` are equivalent. For a cloned Limetry repository, use the root Yarn
Berry workspace instructions.

Requires Node.js 20 or newer.

## Evaluate an action

`LIMETRY_API_KEY` is a bearer from `limetry setup` → `limetry token create` (Cloud
sign-in at limetry.com) or your organization. Default API origin is
`https://api.limetry.com`; set `LIMETRY_BASE_URL` only for self-hosted nodes.

The v1 API hosts `api.limetry.org` and `api.app.limetry.com` are retired. Use
`api.limetry.com` (or `api.dev.limetry.com` for the hosted development stack).

```ts
import { createRemoteEngine } from "@limetry/sdk"

const engine = createRemoteEngine()

const result = await engine.evaluateAction({
  intent_id: "11111111-1111-4111-8111-111111111111",
  policy_id: "22222222-2222-4222-8222-222222222222",
  agent_id: "checkout-agent",
  action_type: "http.request",
  resource: "https://example.com/orders",
})

console.log(result.decision)
```

`decision` is `allow`, `deny`, or `approval_required`. Adapters such as `@limetry/cli`, `@limetry/sql`, and `@limetry/shopify` call this same engine.

## Privacy

Do not put API keys, passwords, or chat transcripts in action metadata. Use `redactDetails` and `projectIntentForAudit` before you store an audit record. The default audit mode keeps a minimized projection.

## License

MIT
