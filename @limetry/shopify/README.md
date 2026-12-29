[**Limetry v1.2.136**](../../README.md)

***

[Limetry](../../README.md) / @limetry/shopify

# `@limetry/shopify`

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/limetry/limetry/branch/main/graph/badge.svg?flag=shopify)](https://codecov.io/gh/limetry/limetry/flag/shopify)
[![npm](https://img.shields.io/npm/v/@limetry/shopify)](https://www.npmjs.com/package/@limetry/shopify)

> [!NOTE]
> **Origin:** A design partner's support agent issued fourteen refunds totaling $3,200 in two
> minutes — each individually valid, none approved by a human. Prompt-level limits are
> advisory, so `@limetry/shopify` holds the Admin token in the runtime and evaluates every
> mutation before Shopify sees it. Limetry evaluates; Shopify still performs the mutation.

Admin API mutation firewall that holds `SHOPIFY_ADMIN_TOKEN` and only refunds, discounts, or
inventory updates after Limetry returns `allow`.

This is a **library in your agent runtime**, not a Shopify App or Admin/Checkout extension.
Merchants do not install Limetry from the Shopify App Store. Your backend (or MCP host) already
holds the Admin token; Limetry decides whether that process may mutate.

## Live demo in this repo

[`.github/workflows/limetry-shopify-gate.yml`](../../_media/limetry-shopify-gate.yml)
starts a Limetry node in the job, applies [`policies/refunds.json`](../../_media/refunds.json), then:

1. Evaluates a **$10** `shopify.refund` — must **allow** (dry-run; Admin API is never called).
2. Evaluates a **$500** refund — must **deny** (`max_cost_minor` is $25.00).
3. Evaluates `shopify.inventory` set to 0 — must **deny** (`shopify.inventory` is in `denied_action_types`).

No Shopify Partner app, store, or `SHOPIFY_ADMIN_TOKEN` is required for that check. A later
optional step is a Partner **development store** with a token in GitHub secrets on trusted
`push` only, still using this same firewall with `dryRun: false`.

## Install

```bash
npm install @limetry/shopify @limetry/sdk
```

This installs published packages, so npm, Yarn, or pnpm are valid choices.
For a cloned Limetry repository, use the root Yarn Berry workspace instructions
instead of installing from the workspace.

## Usage

```ts
import { ShopifyActionFirewall, createShopifyActionPolicy } from "@limetry/shopify"

const firewall = new ShopifyActionFirewall({
  shopDomain: "acme.myshopify.com",
  adminToken: process.env.SHOPIFY_ADMIN_TOKEN!,
  apiKey: process.env.LIMETRY_API_KEY!,
  policyId: process.env.LIMETRY_POLICY_ID!,
  dryRun: true,
})

const result = await firewall.createRefund({
  orderId: "5678",
  amountMinor: 2500,
})

if (result.evaluation.decision === "approval_required") {
  // Pause until POST /v1/approvals/:id/approve with the same intent payload hash
}
```

`createShopifyActionPolicy` ships a broader template: it allows `shopify.inventory` and
routes `shopify.refund` to approval via `require_approval_action_types`. It also lists
`shopify.refund` in `require_cost_action_types`, so a refund without a cost needs approval. Its
limits are in USD unless you pass `currency` (for example `currency: "EUR"`), and a refund in
any other currency is denied. A `shopify.discount` needs approval from 25 percent and is
denied above 99 percent. Change that with `approvalDiscountPercent` and `maxDiscountPercent`.
The CI demo policy
(`policies/refunds.json`) is stricter — it denies inventory outright. Pick one deliberately
rather than assuming they match. Approvals resolve through `POST /v1/approvals/:id/approve`
on your Limetry server.

## Apply the repo policy on your evaluation server

```bash
limetry setup
limetry policy apply --file packages/shopify/policies/refunds.json
```

Shopify Admin mutation firewall and policy templates (`\@limetry/shopify`).

Evaluates refund, discount, and inventory ActionIntents before calling Admin API.
Default dry-run mode evaluates without executing.

## Classes

- [ShopifyActionFirewall](classes/ShopifyActionFirewall.md)

## Type Aliases

- [ShopifyFirewallOptions](type-aliases/ShopifyFirewallOptions.md)
- [ShopifyMutationResult](type-aliases/ShopifyMutationResult.md)

## Functions

- [createShopifyActionPolicy](functions/createShopifyActionPolicy.md)
