# Changelog

Human-readable notes for each Limetry release. Versions follow SemVer tags on
`main`. Production tags publish the npm and PyPI packages. GitHub Releases with a
signed source tarball start on the next production cut.

Use these notes to decide whether to upgrade and what the upgrade changes.
Internal packaging-only tags say so explicitly.

## Unreleased

CI now runs on AWS CodeBuild runners, caches `node_modules`, and uploads Codecov
from one job. TypeDoc works with minimatch 11. Native rebuilds work with tar 8.
Python and npm dependency floors moved past published advisories. Scorecard now
runs on GitHub-hosted Ubuntu. `CODEOWNERS` covers the default branch.

Release notes for every tagged version are in this file. Python SDK and example
code are linted with Ruff in CI. Bug reports use GitHub issue templates.
Vulnerability reports can use a private GitHub advisory or email.

**Upgrade note for self-hosted servers.** The server now needs strong, unique
`LIMETRY_BEARER_TOKEN`, `JWT_SECRET`, and `DECISION_HMAC_SECRET` values (at least
32 characters, no placeholders) unless `NODE_ENV` is exactly `development` or
`test`. This includes servers where `NODE_ENV` is unset. The Docker image now
defaults to `NODE_ENV=production`, needs Postgres, and runs as the `node` user.
With `NODE_ENV=development` its SQLite data is in `/home/node/.limetry`, so move
any volume mounted at `/root/.limetry`.

Upgrade note: a policy with a cost limit and a `currency` now denies costs in any
other currency. The MCP `limetry_upsert_policy` tool defaults `currency` to `USD`,
so set it when your costs use another one. Policies with malformed rule fields are
now denied. Upgrade servers before policies use `require_cost_action_types`: older
servers drop the field silently, so the rule would not apply.

Upgrade note: policy decisions are stricter in this release.

- Allow patterns no longer match a resource that resolves outside them, such as
  `file:/workspace/../etc/shadow`. Block and approval patterns now ignore case, whitespace,
  and invisible characters, and match resolved paths and full git refs.
- `@limetry/sql` classes `COPY` with a server file or program as `sql.ddl`, along with
  functions such as `pg_read_file`, `lo_import`, and `dblink`.
- `@limetry/ci` treats any event on a pull request ref as untrusted, and
  `buildRepoShaResource` throws when the repository or commit SHA is malformed.
- `createShopifyActionPolicy` holds discounts from 25 percent and denies them above 99
  percent. Create and apply the policy again to get this. Upgrade `@limetry/shopify` in the
  agent at the same time: older versions do not send the percentage, so every discount is held.

Two optional policy fields are new: `cost_window_seconds` and `metadata_limits`. Upgrade
servers before policies use them, because older servers drop the fields silently. Limetry
Cloud does not track recent costs yet, so it holds every cost under a policy that sets
`cost_window_seconds`.

## 1.2.134 (2026-12-18)

The CLI can be installed from the Homebrew tap (`brew install limetry/tap/limetry`).
MCP Registry metadata matches the dual install path. The CLI dropped an unused
`node-fetch` dependency. Cloud and assistant tests cover Neon removal and AI
routing.

## 1.2.132 (2026-12-17)

Coverage moved toward 80%. GitHub Actions pins, least-privilege tokens, and
property tests landed. ContactForm tests iterate `NodeList` with `Array.from`.
CodeQL SARIF upload was bumped.

## 1.2.131 (2026-12-17)

Cloud stacks dropped Neon. The former `rds` stack is now `cloud`. Default AWS
region is `us-west-2`. Ask Limetry eval formatting was cleaned up.

## 1.2.130 (2026-12-16)

Assistant model routing is centralized, with Langfuse observability. The local
Neon provider compiles before Pulumi runs.

## 1.2.129 (2026-12-16)

Ask Limetry evals run on demand and weekly, not on every pull request. Forty-one
dependencies were bumped, including a stale preflight lock entry. README
formatting was fixed.

## 1.2.128 (2026-12-16)

The default chat model is Sonnet 5.5. Contact-form Turnstile checks skip the
action assertion when the test secret is in use.

## 1.2.127 (2026-12-16)

Default chat port is 3870.

## 1.2.126 (2026-12-16)

Default cloud port is 3850. Docs and CI examples use placeholder secrets instead
of secret-shaped strings.

## 1.2.125 (2026-12-15)

Policy-decision and Ask Limetry golden-set evals landed. Terms of use name Oregon
as governing law.

## 1.2.123 (2026-12-14)

Blog posts show an author byline, and the site has an accessibility page.
Contact-form spam that passes Turnstile is dropped. `docs:check` rebuilds UI
dist before TypeDoc.

## 1.2.122 (2026-12-14)

The remaining 21 blog posts gained covers, diagrams, and tables. Hono and
`@hono/node-server` were bumped.

## 1.2.121 (2026-12-12)

The evaluate package runs Stryker mutation tests.

## 1.2.120 (2026-12-11)

Packaging and maintenance updates for this release line.

## 1.2.119 (2026-12-11)

Five pilot blog posts were rewritten with covers, diagrams, and tables. The site
gained blog covers, figures, table frames, and a media manifest.

## 1.2.118 (2026-12-11)

The assistant falls back to the memory corpus when pgvector dimensions mismatch.
App-version channel and the cloud Vitest Neon stub were stabilized.

## 1.2.117 (2026-12-11)

Ten blog posts covering October to December work were published.

## 1.2.116 (2026-12-11)

Cloud CTAs support cmd-click to open a new tab. Use-case verticals stay in one
horizontal row. Verticals copy was corrected.

## 1.2.115 (2026-12-10)

MCP landing mobile navigation was fixed.

## 1.2.114 (2026-12-10)

MCP pages restore Geist fonts and match the mobile nav drawer.

## 1.2.113 (2026-12-09)

Production env is preserved during Next builds. Shared UI source imports stay
bundler-compatible. MCP marketing chrome matches the rest of the site.

## 1.2.112 (2026-12-07)

MCP gained a Hono landing page, playground, and server v2. Smoke tests and the
cross-realm auth gate were unblocked. Shared Node/Yarn and Python setup actions
were extracted for CI.

## 1.2.111 (2026-12-04)

CLI Cloud setup gained `--yes`, a mint prompt, and a Tokens deep link. Nested
worktrees are ignored by Cursor indexing. Security and general dependency groups
were bumped.

## 1.2.110 (2026-12-03)

MCP serves remote Streamable HTTP with OAuth at `mcp.limetry.org`. Get-started
docs lead with Limetry Cloud CLI setup. CLI token scopes match Cloud, and setup
prints next steps.

## 1.2.109 (2026-12-03)

MCP shipped a Streamable HTTP server, OAuth, and a Lambda bundle. Static Bearer
API keys now carry `expiresAt`. The server Docker image installs native build
tools. CI pins ESLint 9 and refreshes `yarn.lock` for immutable installs.

## 1.2.108 (2026-12-02)

The home page gained five Core interactive demos and restored the evaluate-flow
animation. Codecov uploads and README badges landed. A Scorecard workflow was
added. Marketplace CI docs describe one Action listing.

## 1.2.107 (2026-11-29)

Dependabot watches `sdk-python` pip dependencies. The security contact email was
corrected. Tailwind v4 `entryPoints` are wired for canonical class autofix.
Limetry-family nav links stay in the same tab.

## 1.2.106 (2026-11-24)

Ask and contact events log to the shared Dynamo audit table.

## 1.2.105 (2026-11-23)

The footer and contact inputs work in dark mode. The public API is Ask Limetry
plus contact. Site search is served from `/search.json`. The SDK parses AWS
`den` beta version labels.

## 1.2.103 (2026-11-22)

Packages expose a bare `AppVersion`. Footers use `AppFooterVersion`.

## 1.2.102 (2026-11-22)

Published CLIs use the release channel. CI builds embed `build-info`.

## 1.2.101 (2026-11-22)

The Python SDK version stamp matches product 1.2.100. The Get started nav item
is disabled.

## 1.2.100 (2026-11-22)

The `limetry` Python SDK is published to PyPI. Five Python SDK demos landed, and
existing demos were migrated. Site, docs, and install guides promote the Python
SDK.

## 1.2.99 (2026-11-22)

The Fastify aws-lambda adapter registers before `ready()`. The SDK prefers baked
app version labels and dual-package exports.

## 1.2.98 (2026-11-22)

Contact forms on limetry.org use Cloudflare Turnstile, including the shared
invisible widget. OpenAPI JSON is served from Lambda; Swagger UI stays on the
static site. How-it-works and feature pickers are tablists.

## 1.2.97 (2026-11-21)

API landing origins are stamped. The Health nav item was removed.

## 1.2.96 (2026-11-20)

Web and public APIs have branded 404 and error pages. `AppVersion` reads one
root `build-info.json`. API status and landing chrome stay out of `versionGate`.

## 1.2.95 (2026-11-19)

`AppVersion` is unified as `vA.B.C-X` / `vA.B.C-dev-Y`. Builds record
`build-info` and `AppBuild` for footer deploy ids. Contact adapters use shared
`CONTACT_*` config. Local web+api shutdown tears down yarn/tsx process groups.

## 1.2.94 (2026-11-19)

The shared `ContactForm` is used on the site, with Contact placed above Discord.

## 1.2.93 (2026-11-19)

Ask Limetry and contact run as a standalone public API. The site gained a
contact page and a site-wide contact strip. Password managers no longer treat
contact fields as a login form.

## 1.2.92 (2026-11-18)

Ask Limetry uses Fastify, JSON Schema OpenAPI, and same-origin
`/api/assistant`. The default Bedrock model is
`us.anthropic.claude-sonnet-4-6`.

## 1.2.91 (2026-11-18)

limetry.org hosts Ask Limetry through Bedrock Converse and `packages/assistant`.
RAG product surfaces were renamed to the Ask Limetry assistant.

## 1.2.90 (2026-11-18)

Ask Limetry became a conversational product chat.

## 1.2.89 (2026-11-17)

Packaging and maintenance updates for this release line.

## 1.2.88 (2026-11-17)

Releases use the releasekit CLI. Product version is read from `package.json`.
The Lambda bundle stamps the product version. UI packages emit declarations for
consumers. Vercel deploy scripts moved to the parent workspace archive.

## 1.2.87 (2026-11-12)

Packaging and maintenance updates for this release line.

## 1.2.86 (2026-11-07)

Packaging and maintenance updates for this release line.

## 1.2.85 (2026-11-06)

The chat route handles CORS. The web theme toggle follows `resolvedTheme`.

## 1.2.84 (2026-11-06)

The web theme is shared with Cloud through `storageKey` and `?theme=`.

## 1.2.83 (2026-11-06)

Packaging and maintenance updates for this release line.

## 1.2.82 (2026-11-05)

Docs gained a conversational ask UI and a floating chat button. The server
exposes a portable docs RAG chat API. Cloud marketing links no longer bake in
localhost. Pulumi wires docs RAG environment for Cloud.

## 1.2.81 (2026-11-05)

A shared evaluation kernel and drizzle database package landed. Cloud Pulumi
deployment was restored. Setup tokens are verified, and local browser token
creation works. OpenAPI policy routes and API catalogs were aligned. Releases
fail if `yarn.lock` lags the SDK range.

## 1.2.80 (2026-10-13)

Cloud `@limetry` dependency ranges are stamped during version sync. `yarn.lock`
was refreshed for `@limetry/sdk` `^1.2.79`.

## 1.2.79 (2026-10-13)

`yarn.lock` was refreshed for `@limetry/sdk` `^1.2.78` and release stamps.

## 1.2.78 (2026-10-13)

`yarn.lock` matches `@limetry/sdk` `^1.2.77` peer ranges.

## 1.2.77 (2026-10-13)

UI footer tests run on Vitest, and CI gates on them.

## 1.2.76 (2026-10-12)

The architecture diagram was improved, and the docs header is pinned.

## 1.2.75 (2026-10-12)

Server architecture and data-dictionary docs were added.

## 1.2.74 (2026-10-12)

AWS Pulumi infra moved into the limetry-enterprise repository.

## 1.2.72 (2026-10-12)

The site uses one footer link set, glass sticky headers, and the gradient
Limetry wordmark.

## 1.2.71 (2026-10-11)

CLI browser callback after Cloud setup is clearer. Setup prints the Cloud
authorize URL. API and web headers stay full-width and sticky. Desktop nav
shows at the `md` breakpoint.

## 1.2.70 (2026-10-11)

Publish installs keep the cloud Pulumi stack out of the Yarn graph.

## 1.2.69 (2026-10-11)

The Yarn lockfile was realigned for the `@pulumi/neon` file SDK hash.

## 1.2.68 (2026-10-11)

Cloud is enabled.

## 1.2.67 (2026-10-11)

Packaging and maintenance updates for this release line.

## 1.2.66 (2026-10-10)

Deployment can target more than one cloud.

## 1.2.64 (2026-10-06)

CLI onboarding can use the browser for Cloud. OSS and Cloud CLI setup targets
are explicit. Cloud URLs and local web routing were aligned.

## 1.2.63 (2026-10-06)

Release rollback restores state safely. npm clients default to production
Limetry API URLs. Isolated memory policies seed across API instances. Load
tests can target memory mode and API-only stacks. The native drawer presents as
a modal and no longer swallows row presses.

## 1.2.61 (2026-10-04)

API-only load test infrastructure landed.

## 1.2.60 (2026-10-04)

Packaging and maintenance updates for this release line.

## 1.2.59 (2026-10-04)

The native drawer presents as a modal, row presses are kept, and internal
Limetry links stay in the current window.

## 1.2.58 (2026-10-04)

Limetry documentation links were corrected.

## 1.2.57 (2026-10-04)

Package paths are restored after artifact download.

## 1.2.56 (2026-10-04)

npm publish no longer runs Yarn builds in the lifecycle. Mobile drawer touch
targets are larger.

## 1.2.55 (2026-10-03)

Install docs promote published packages and package-manager-neutral setup.
Public email links were replaced with the contact form. OSS Cloud links stay
behind the launch flag.

## 1.2.54 (2026-10-03)

CLI login failures are explained, and prompt cancellation is quiet.

## 1.2.53 (2026-10-02)

Docs types generate before the web typecheck.

## 1.2.52 (2026-10-02)

Each npm package publishes from its own job. The Shopify gate no longer expands
dollar amounts.

## 1.2.51 (2026-10-02)

Releases can deploy both stacks from either checkout. Preflight builds before
the server, and workspace `tsgo` resolves.

## 1.2.50 (2026-10-02)

Packaging and maintenance updates for this release line.

## 1.2.49 (2026-10-02)

Yarn installs in CI are immutable and limited to Ubuntu. npm publish manifests
keep semver ranges.

## 1.2.48 (2026-10-02)

Production releases deploy to the prod stack. Sibling release versions are
adopted instead of bumping again. The S3 stack-export cleanup script is typed.

## 1.2.47 (2026-10-02)

Cloud links stay hidden until launch is turned on. Schemas are versioned apart
from the shared product semver.

## 1.2.46 (2026-10-02)

Copyright notices were updated.

## 1.2.45 (2026-10-02)

The API landing footer matches the marketing site. The drawer active rail and
menu close behavior were fixed.

## 1.2.44 (2026-10-02)

All npm packages publish from one release tag, using semver and trusted
publishing. Social sign-in can be turned off with public flags. Header links no
longer overlap the hero indicator.

## 1.2.042 (2026-10-01)

Interactive npm package publishing landed.

## 1.2.041 (2026-10-01)

Packaging and maintenance updates for this release line.

## 1.2.040 (2026-10-01)

Static docs have a root route.

## 1.2.039 (2026-10-01)

Discussions documentation was updated. Discord is listed as a community channel.

## 1.2.038 (2026-09-30)

Discussions were added.

## 1.2.037 (2026-09-28)

First tagged 1.2 line in this changelog. `yarn release` stamps a shared version.
TypeDoc and OpenAPI regen cover the evaluate API. Safari blank pages after
static deploys were fixed. npm package publishing became interactive. Stack
health metrics, budgets, and CloudWatch alarms landed. Cloudflare DNS records
stay DNS-only.
