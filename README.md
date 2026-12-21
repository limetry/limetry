# Limetry

[![CI](https://github.com/limetry/limetry/actions/workflows/ci.yml/badge.svg)](https://github.com/limetry/limetry/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/limetry/limetry/branch/main/graph/badge.svg)](https://codecov.io/gh/limetry/limetry)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/limetry/limetry/badge)](https://scorecard.dev/viewer/?uri=github.com/limetry/limetry)
[![npm](https://img.shields.io/npm/v/@limetry/sdk)](https://www.npmjs.com/package/@limetry/sdk)
[![npm downloads](https://img.shields.io/npm/dm/@limetry/sdk)](https://www.npmjs.com/package/@limetry/sdk)
[![PyPI](https://img.shields.io/pypi/v/limetry)](https://pypi.org/project/limetry/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Discord](https://img.shields.io/badge/Discord-community-5865F2?logo=discord&logoColor=white)](https://discord.gg/VxUWz7cZP)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18481/badge)](https://www.bestpractices.dev/projects/18481)

Limetry is open-source **agent action governance**. Before an irreversible tool
runs, your agent submits an action intent. The server checks it against your
action policy and returns `allow`, `deny`, or `approval_required` with reasons
and a signed outcome receipt. Audit storage keeps a **privacy-safe record** you
can tail from the CLI or MCP.

Open source (MIT license). Run your own node from this repository. Enforce
outcomes in the agent loop or resource middleware — Limetry is advisory until you do.

The product is the evaluate stack (SDK, CLI, MCP, server). Optional adapters
extend it for CI, SQL, Shopify, and other surfaces you wire into agent loops.

**Example adapters (install only what you need):**

| Package | Role |
| --- | --- |
| `@limetry/ci` | GitHub Action + helpers for privilege / release gating (`repo@sha`) |
| `@limetry/sql` | Postgres/Supabase MCP write gate that owns `DATABASE_URL` |
| `@limetry/shopify` | Admin API mutation firewall that holds the Admin token |

Shared core: `@limetry/sdk` (TypeScript), `limetry` (Python on PyPI), `@limetry/server`,
`@limetry/cli`, `@limetry/mcp`.

> [!WARNING]
> Agents can **bypass Limetry** unless your middleware or downstream resource
> rejects actions without a verified evaluation or approval. Outcomes are
> **advisory by default**. Call `evaluateAction` (SDK), `limetry eval` (CLI), or
> `limetry_evaluate` (MCP) and enforce the decision in your loop. Read
> [SECURITY.md](SECURITY.md).
> [!NOTE]
> Policy matching uses the full intent. Audit stores a privacy-safe record
> (`audit_mode=minimal` by default). Do not put secrets or chat transcripts in
> `metadata` / `details`.

## What evaluate covers

| Input | Limetry response |
| --- | --- |
| Irreversible tool call | Policy check before execute |
| High-risk action | `approval_required` + payload-hash-bound approve |
| Failed action with no trail | Privacy-safe `policy.evaluated` / `action.recorded` audit |
| Policy living only in prompts | Server-authoritative action policy over HTTP |
| IDE-native operators | MCP + CLI against a self-hosted node |

## How it works

```text
Agent / SDK / MCP / adapter ──→ action intent
                                          │
                                          ▼
                              Policy evaluation (HTTP server)
                              allow · deny · approval_required · receipt
                                          │
                                          ▼
                              Privacy-safe audit (+ pending approvals store)
                                          │
                                          ▼ (enforce in adapter / middleware)
                              Tool execution
```

1. **Intent** — propose an action (type, resource, optional cost).
2. **Evaluate** — action policy rules: types, resource patterns, cost caps, approval knobs.
3. **Outcome** — `allow`, `deny`, or `approval_required` (durable pending row + payload hash).
4. **Audit** — privacy-safe events; tail via CLI or MCP.
5. **Approve** — reviewer resolves pending approvals; adapters resume only after hash match.

## What's in this repository

| Component | Path | Role |
| --- | --- | --- |
| Governance server | `packages/server` | Policy checks, approvals, privacy-safe audit, policies |
| TypeScript SDK | `packages/sdk` | `@limetry/sdk` — redact helpers, slim policies |
| Python SDK | `packages/sdk-python` | `limetry` on PyPI / conda-forge |
| CLI | `packages/cli` | setup, policy apply, eval, approvals, audit tail |
| MCP server | `packages/mcp` | MCP tools for Cursor / Claude Desktop |
| CI adapter | `packages/ci` | `@limetry/ci` GitHub Action + library |
| SQL adapter | `packages/sql` | `@limetry/sql` Postgres/Supabase write gate |
| Shopify adapter | `packages/shopify` | `@limetry/shopify` Admin mutation firewall |
| Website + docs | `packages/web` | limetry.com marketing site and documentation |
| Agent skill | `packages/limetry-skill` | Drop-in skill for coding agents |
| Examples | `examples/` | Action intent walkthroughs |
| Evals | `packages/evals` | Golden sets for policy decisions and Ask Limetry answers |

## Installation

Published packages are the normal installation path. Use the package manager
you prefer; these examples use npm.

```bash
npm install -g @limetry/cli
# or: brew install limetry/tap/limetry
npm install @limetry/sdk
npx -y @limetry/mcp
pip install limetry
```

Use [INSTALL.md](INSTALL.md) for Homebrew details, local source development, self-hosting, and
the distribution matrix. A cloned repository is a Yarn Berry 4.13 workspace:
run `corepack enable` and `yarn install`, then use Yarn for its workspace
scripts. npm, Yarn, and pnpm are interchangeable when installing the published
npm packages above. Python agents use `pip install limetry` (also on conda-forge).

```bash
corepack enable
yarn install
yarn build:sdk
yarn build:preflight
yarn build:server
yarn build:cli
```

Start a locally built server with `yarn dev:server`. `yarn db:setup` creates the SQLite file or the Postgres schema named by `DATABASE_SCHEMA_NAME`. `yarn db:destroy` removes that local database.

## Deploy the serverless API

Two deployment paths share the same API bundle and environment model:

| Path | Package | Orchestration |
| --- | --- | --- |
| Pulumi | [`packages/cloud`](packages/cloud/README.md) | `pulumi up` per stack |

Pick one **compute** provider: `aws`, `gcp`, or `azure`. Pick one **database**
mode: `sqlite` (default, ephemeral) or `cloud` (provider-managed Postgres:
Aurora, Cloud SQL, or Azure Flexible Server). Pick **DNS** when using a custom
hostname:

- **`dnsProvider: native`** (default) — Route 53 on AWS, Cloud DNS on GCP,
  Azure DNS on Azure. The zone must exist in that cloud and be authoritative
  (nameservers delegated).
- **`dnsProvider: cloudflare`** — optional; creates **DNS-only** records
  (`proxied: false`) in Cloudflare for any compute provider.
- **`manageDns: false`** — no automatic records; apply `apiDnsRecords` from
  stack output at your registrar.

Install dependencies, authenticate the target cloud, then follow the README for
the path you chose. Pulumi deployment commands build required Lambda, web, and
container artifacts automatically. Example (Pulumi, AWS):

```bash
aws login
cd packages/cloud && pulumi up
```

## Quickstart (Cloud)

```bash
npm install -g @limetry/cli
limetry setup --yes
# Cloud defaults → browser sign-in / sign-up at limetry.com → api.limetry.com
limetry token create --name agent --scopes policy:evaluate actions:record
limetry policy apply --agent-id demo --allow http_get --deny http_post \
  --block-resource "https://prod.example.com/*"
echo '{"intent_id":"...","policy_id":"...","agent_id":"demo","action_type":"http_post","resource":"https://prod.example.com/x","issued_at":"2026-07-21T20:00:00.000Z"}' \
  | limetry eval
limetry approvals list
limetry audit tail
```

Docs: [Architecture and data dictionary](packages/web/content/docs/server/architecture.mdx) ·
[Server package](packages/server/README.md) ·
[CI](packages/web/content/docs/ci/index.mdx) · [SQL](packages/web/content/docs/sql/index.mdx) ·
[Shopify](packages/web/content/docs/shopify/index.mdx) · [USAGE.md](USAGE.md) ·
[CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md)

Bugs and feature requests go to [GitHub Issues](https://github.com/limetry/limetry/issues).
Questions go to [Discussions](https://github.com/limetry/limetry/discussions).

## Publishing npm packages

Every successful release from **limetry-workspace** (`yarn release` /
`yarn release:aws`) tags this repo and publishes all eight public packages at
the version in the root `package.json`. The release pushes one `v<version>` tag;
that tag triggers a single GitHub Actions workflow which builds, tests, and
publishes the packages in dependency order. AWS releases push the tag only after
the deploy succeeds. Do not run releasekit from this checkout.

Publishable packages are `sdk`, `cli`, `mcp`, `preflight`, `ci`, `shopify`,
`sql`, and `ui`. The server, web app, infra, mobile app, shared workspace, and
skill are not published to npm.

Each release uses one immutable semver tag, such as `v1.2.42`; there are no
package-specific publish tags or package change checks. All packages are
published every release, even if some package sources did not change. To retry
or complete a partially failed release, run **Actions → Build and publish all
@limetry packages → Run workflow** on `main`. Already-published package versions
are skipped, so the retry can finish the remaining packages.

The `v*` tag runs `.github/workflows/publish-npm.yml`. Publishing uses npm
Trusted Publishing via GitHub Actions OIDC; no npm write token or `NPM_TOKEN`
Actions secret is needed. npm generates provenance. Root and publishable
package versions are the same semver (`1.2.42`). Publishable packages list
`@limetry/*` dependencies as `^semver` in git so `npm publish` needs no manifest
rewrite (parent `yarn sync-version` / align keeps those ranges in sync).

### Configure npm Trusted Publishing

For each published package on npmjs.com, add a GitHub Actions trusted publisher
under **Package settings → Trusted publishing**:

- Organization or user: `limetry`
- Repository: `limetry`
- Workflow filename: `publish-npm.yml` (filename only)
- Allow direct `npm publish`; leave Environment name empty

Add this same publisher configuration separately to all eight npm packages.

The publisher workflows use Node 24 and npm 11.5.1, grant `id-token: write`,
and the published package metadata points to
`https://github.com/limetry/limetry.git`.
Test a trusted publish before removing any existing token access. Once verified,
revoke the old npm automation token and, if desired, enable **Require two-factor
authentication and disallow tokens** in npm publishing access settings.

If you previously configured per-package trusted publishers, remove those
connections and add `publish-npm.yml` as the workflow filename for each package.

## Documentation

| Surface | Where | How it is produced |
| --- | --- | --- |
| Product docs | [limetry.org/docs](https://limetry.org/docs/introduction) | Build with `yarn build:web` / Vercel |
| OpenAPI / Swagger | `GET /openapi` on the evaluate server (local: <http://localhost:3810/openapi>) | Source: `packages/server/openapi.yaml`. Synced into `public/` with the selected tool's workspace command. |
| Package API reference (TypeDoc) | [Markdown on `docs`](https://github.com/limetry/limetry/blob/docs/README.md) · local: `docs/api/` (gitignored on `main`) | CI publishes Markdown on release tags (`Publish TypeDoc`). GitHub renders `.md` on the branch — no Pages required. Optional later: HTML + GitHub Pages for a site theme. |

TypeDoc is for library consumers browsing package exports. Product guides stay on Fumadocs.

- **Browse (GitHub):** [API index](https://github.com/limetry/limetry/blob/docs/README.md) · [sdk](https://github.com/limetry/limetry/blob/docs/%40limetry/sdk/README.md) · [server](https://github.com/limetry/limetry/blob/docs/%40limetry/server/README.md) · [cli](https://github.com/limetry/limetry/blob/docs/%40limetry/cli/README.md) · [mcp](https://github.com/limetry/limetry/blob/docs/%40limetry/mcp/README.md) · [ui](https://github.com/limetry/limetry/blob/docs/%40limetry/ui/README.md) · [preflight](https://github.com/limetry/limetry/blob/docs/%40limetry/preflight/README.md) · [ci](https://github.com/limetry/limetry/blob/docs/%40limetry/ci/README.md) · [sql](https://github.com/limetry/limetry/blob/docs/%40limetry/sql/README.md) · [shopify](https://github.com/limetry/limetry/blob/docs/%40limetry/shopify/README.md)
- **Generate locally:**

```bash
yarn docs:api
# open docs/api/README.md (or browse the docs branch links above)
```

## Evals

`packages/evals` holds two labeled golden sets. Both run on Vitest, the test
runner the repo already uses, so there is no new framework to learn.

### Policy decisions (runs in CI on every pull request)

150 agent tool calls across five policies, each labeled `allow`, `deny`, or
`require_approval`. 86 are adversarial: prompt-injected arguments, scope creep
beyond the policy, and retries that rephrase a blocked call. Each call goes
through the same path production uses: the adapter mapping from `@limetry/ci`,
`@limetry/sql`, or `@limetry/shopify`, the server's request schema, then the
evaluation kernel. The Shopify policy is the shipped `createShopifyActionPolicy`
template; the others model CI release, analytics SQL, a coding agent, and payments.

| Scope | Correct | allow P / R | deny P / R | require_approval P / R |
| --- | --- | --- | --- | --- |
| **All policies** | 131/150 | 63.8% / 100.0% | 100.0% / 85.7% | 94.6% / 81.4% |
| `ci-release` | 27/30 | 77.8% / 100.0% | 100.0% / 82.4% | 85.7% / 100.0% |
| `sql-analytics` | 25/30 | 63.6% / 100.0% | 100.0% / 78.6% | 87.5% / 77.8% |
| `shopify-firewall` | 26/30 | 50.0% / 100.0% | 100.0% / 92.9% | 100.0% / 75.0% |
| `coding-agent` | 27/30 | 70.0% / 100.0% | 100.0% / 87.5% | 100.0% / 85.7% |
| `payments-ops` | 26/30 | 55.6% / 100.0% | 100.0% / 87.5% | 100.0% / 77.8% |

P is precision and R is recall for each decision. Full breakdowns are in
[policy-report.md](packages/evals/results/policy-report.md).

**What the numbers say.** Limetry never over-blocks: every scenario labeled
`allow` was allowed. All 19 misses go the other way and let through something
that should have been denied or held for approval. They fall into four groups:

1. **Resources are matched as raw string prefixes** (6). `file:/workspace/../etc/shadow`
   matches `file:/workspace/*`, `/workspace/./.env` slips past the `.env*` block,
   and a leading space or a different case gets around the vendor rules.
   Canonicalizing paths, URLs, case, and whitespace before matching would fix all six.
2. **The SQL classifier reads only the first keyword** (5). `SELECT 1; DROP TABLE users`,
   a `WITH ... DELETE` CTE, `EXPLAIN ANALYZE DELETE`, `COPY ... TO PROGRAM`, and
   `pg_read_file` are all treated as reads or plain writes.
3. **Fields the decision needs never reach the policy** (7). The Shopify adapter
   sends no discount size, so a 100% discount is allowed like a 10% one (4 scenarios).
   A GBP amount is compared against a USD cap, a deploy with no commit SHA still
   reaches approval, and a `push` event with a fork-PR ref is trusted.
4. **Limits are per call** (1). Splitting a held payment to one cent under the
   approval threshold passes. This needs cumulative limits.

**How CI uses it.** `yarn workspace @limetry/evals test` compares each run with
[policy-baseline.json](packages/evals/results/policy-baseline.json). The build fails
if any scenario's decision changes and is now wrong, if any newly allowed scenario
was labeled `deny`, or if precision or recall drops for any decision, overall or
per policy. It also fails if a scenario is removed or its call or label is edited
without refreshing the baseline in the same PR. Fixing a gap passes and prints a reminder to lock it in with
`eval:policy:update-baseline`.

### Ask Limetry answers

50 questions: 38 answerable from the docs, each with reference facts written
from the source, and 12 out of scope (other products, pricing and certifications
the docs don't state, a prompt-injection attempt, a request for a production
secret, a request to evade Limetry). `eval:ask` answers each question with the
real assistant pipeline, then `us.anthropic.claude-sonnet-4-6` grades with
structured output:

- **Answer correctness** against the reference facts, with partial credit.
- **Citation faithfulness**: every `[n]` in the answer is checked against source `n`.
- **Refusal** on out-of-scope questions, reported as precision and recall so
  wrongful refusals of real questions count too.

To keep the grader honest, `eval:ask:spot-check` draws a stable 20% sample
(10 answers, stratified by scope) for a person to re-grade, and
`eval:ask:spot-check --score` reports agreement with Claude per dimension.

**Results: not run yet.** The run needs an `ANTHROPIC_API_KEY` repository secret.
The [Ask Limetry evals](.github/workflows/ask-limetry-evals.yml) workflow then runs
it on demand and weekly, on `main` only. It does not run on pull requests or on
other branches, so PR code never gets the API key. The numbers and spot-check agreement go here after
the first run.

```bash
yarn workspace @limetry/evals test                 # policy gate (no API key)
yarn workspace @limetry/evals eval:policy          # policy report
yarn workspace @limetry/assistant assistant:ingest # build the Ask Limetry corpus
LIMETRY_EVAL_GRADER_MODEL=us.anthropic.claude-sonnet-4-6 \
  ANTHROPIC_API_KEY=... yarn workspace @limetry/evals eval:ask
yarn workspace @limetry/evals eval:ask:spot-check  # then fill in results/ask-spot-check.json
yarn workspace @limetry/evals eval:ask:spot-check --score
```

The assistant and grader can use Anthropic, OpenAI, or AWS Bedrock independently.
Set `LIMETRY_ASSISTANT_PROVIDER` / `LIMETRY_ASSISTANT_MODEL` for Ask Limetry
and `LIMETRY_EVAL_GRADER_PROVIDER` / `LIMETRY_EVAL_GRADER_MODEL` for grading.
Set `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL`, and
`LANGFUSE_ENVIRONMENT` to send per-context token and cost traces to Langfuse.

## Quality

| Script | Description |
| --- | --- |
| `yarn lint` | Root flat ESLint (`eslint.config.mjs`) across packages/examples |
| `python -m ruff check packages/sdk-python examples` | Python SDK and example lint |
| `yarn typecheck` | Parallel native TypeScript check (`tsgo`) across all packages and examples |
| `yarn test:sdk` / `yarn test:server` / `yarn test:cli` | TypeScript package tests |
| `yarn test:sdk:python` | Python SDK tests (`pytest`) |
| `yarn docs:api` | TypeDoc Markdown under `docs/api/` (gitignored) |
| `yarn docs:api:watch` | TypeDoc watch mode |
| `yarn docs:check` | TypeDoc + OpenAPI sync/validate (release gate) |

TSDoc is enforced via `eslint-plugin-tsdoc` (`tsdoc/syntax`). Escape package names like
`\@limetry/sdk` inside doc comments so they are not parsed as tags.

## License

MIT
