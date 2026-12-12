[**Limetry v1.2.120**](../../README.md)

***

[Limetry](../../README.md) / @limetry/ci

# `@limetry/ci`

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/limetry/limetry/branch/main/graph/badge.svg?flag=ci)](https://codecov.io/gh/limetry/limetry/flag/ci)
[![npm](https://img.shields.io/npm/v/@limetry/ci)](https://www.npmjs.com/package/@limetry/ci)

> [!NOTE]
> **Origin:** A fork PR shared a workflow with `configure-aws-credentials`. No token was
> stolen. Untrusted code and credential steps ran in the same job (`pull_request_target`
> shape). `@limetry/ci` evaluates `ci_privilege` and `deploy` intents against a policy
> *before* credentials load.

GitHub Action and library helpers that evaluate CI privilege and deploy intents with Limetry
before a workflow uses secrets, OIDC, or production deploy credentials.

## Get started (Cloud)

```bash
npm install -g @limetry/cli
limetry setup --yes
# Cloud defaults → browser sign-in at limetry.com → credential saved locally
limetry token create --name github-actions --scopes policy:evaluate actions:record
# or open https://app.limetry.com/app/tokens after setup
```

Put the one-time token in `secrets.LIMETRY_API_KEY`. Cloud API is
`https://api.limetry.com` by default.

**Marketplace Action** ([limetry/limetry-ci](https://github.com/limetry/limetry-ci)):

```yaml
- uses: limetry/limetry-ci@v1
  with:
    limetry_api_key: ${{ secrets.LIMETRY_API_KEY }}
    policy_id: ${{ vars.LIMETRY_CI_POLICY_ID }}
    action_type: deploy
    require_trusted: "true"
```

This package is the npm library + implementation behind that Action. Nested
example/internal `action.yml` files in the monorepo are not Marketplace listings —
see [MARKETPLACE.md](../../_media/MARKETPLACE.md).

Apply the sample policies:

```bash
limetry policy apply --file packages/ci/policies/ci-privilege.json
limetry policy apply --file packages/ci/policies/deploy.json
```

`LIMETRY_CI_POLICY_ID` for production deploys is the `policy_id` inside `deploy.json`
(`22222222-2222-4222-8222-222222222222`) unless you apply a new UUID.

## What the policies do

| File | Allow | Deny | Used by |
| --- | --- | --- | --- |
| [`policies/ci-privilege.json`](../../_media/ci-privilege.json) | `ci_privilege` | `deploy` | [`.github/workflows/limetry-ci-gate.yml`](../../_media/limetry-ci-gate.yml) |
| [`policies/deploy.json`](../../_media/deploy.json) | `ci_privilege`, `deploy` | — | [`.github/workflows/deploy-infra.yml`](../../.github/workflows/deploy-infra.yml) |

`ci_privilege` is the test/typecheck lane. `deploy` is Pulumi / production publish.
`@limetry/ci` classifies GitHub events against an explicit trusted allowlist (`push`,
`release`, `workflow_dispatch`). Pull-request, review, issue, and `workflow_run` events
are untrusted, and any event not on the allowlist — including `schedule` — is untrusted
by default. Deploy jobs set `require_trusted: true` so fork PRs fail before AWS
credentials are loaded.

## Live demo in this repo

[`.github/workflows/limetry-ci-gate.yml`](../../_media/limetry-ci-gate.yml)
starts a Limetry node in the job, applies `ci-privilege.json`, then:

1. Evaluates `ci_privilege` — must **allow** (tests may run).
2. Evaluates `deploy` — must **deny** and fail that step (`action_type deploy is denied`).

[`.github/workflows/deploy-infra.yml`](../../.github/workflows/deploy-infra.yml) applies
`deploy.json` and evaluates `deploy` with `require_trusted: true` **before**
`configure-aws-credentials`.

That workflow builds `@limetry/ci` from source. `dist/` is gitignored, so
`uses: limetry/limetry/packages/ci@main` cannot run `dist/run-action.js` from a raw checkout.
For dogfooding against monorepo source, `uses: limetry/limetry/packages/ci@…`
still works (`dist/` is gitignored on `main`, so the composite falls back to
`npx @limetry/ci@…` unless you override `package`).

## Library

```ts
import { evaluateCiPrivilege, verifyReleaseReceipt } from "@limetry/ci"

const result = await evaluateCiPrivilege({
  apiKey: process.env.LIMETRY_API_KEY!,
  policyId: process.env.LIMETRY_POLICY_ID!,
  agentId: "github_actions",
  actionType: "deploy",
  repository: "limetry/limetry",
  sha: process.env.GITHUB_SHA!,
  eventName: "push",
})
```

The ActionIntent resource is `owner/repo@sha`. Policy evaluation stays in
`@limetry/sdk` / the Limetry server.

`evaluateCiPrivilege` resolves to `{ evaluation, intent, trust }`. Read the decision
from `result.evaluation.decision` and the event trust from `result.trust`.

CI privilege and deploy gating helpers for GitHub Actions (`\@limetry/ci`).

Classifies event trust, builds ActionIntents, evaluates against a remote
Limetry policy, verifies release receipts, and exposes the Action entrypoint.

## Type Aliases

- [BuildCiIntentInput](type-aliases/BuildCiIntentInput.md)
- [EvaluateCiPrivilegeInput](type-aliases/EvaluateCiPrivilegeInput.md)
- [EvaluateCiPrivilegeResult](type-aliases/EvaluateCiPrivilegeResult.md)
- [EventTrust](type-aliases/EventTrust.md)
- [ReleaseReceiptFields](type-aliases/ReleaseReceiptFields.md)

## Functions

- [buildCiIntent](functions/buildCiIntent.md)
- [buildRepoShaResource](functions/buildRepoShaResource.md)
- [classifyEventTrust](functions/classifyEventTrust.md)
- [evaluateCiPrivilege](functions/evaluateCiPrivilege.md)
- [runAction](functions/runAction.md)
- [verifyReleaseReceipt](functions/verifyReleaseReceipt.md)
