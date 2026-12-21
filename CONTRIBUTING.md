# Contributing to Limetry

Thanks for your interest in improving Limetry. This guide covers the development workflow, coding
standards, and how to get a change merged.

## Development Setup

Follow the source installation in [INSTALL.md](INSTALL.md), then verify your toolchain:

```bash
yarn test:sdk
yarn test:sdk:python
yarn test:server
yarn test:cli
yarn test:examples:python
```

## Repository Layout

| Path | Contents |
| --- | --- |
| `packages/sdk` | TypeScript SDK (`@limetry/sdk`) |
| `packages/sdk-python` | Python SDK (`limetry` on PyPI / conda-forge) |
| `packages/server` | Action governance + telemetry HTTP API |
| `packages/cli` | `limetry` CLI |
| `packages/mcp` | MCP server |
| `packages/web` | Website and documentation |
| `examples/` | Integration examples |

## Coding Standards

### Python SDK

- Package lives under `packages/sdk-python` (src layout, hatchling)
- Public API mirrors `@limetry/sdk` with snake_case names
- Runtime dependency: `httpx` only; Python ≥ 3.11
- Run `python packages/sdk-python/scripts/embed_build_info.py` before publish
- Tests: `pytest packages/sdk-python/tests` (also `yarn test:sdk:python`)
- Example tests: `yarn test:examples:python`
- Lint:

```bash
python -m ruff check packages/sdk-python examples \
  --exclude examples/chatgpt-custom-gpt-payment-governance
```

### TypeScript

- Double quotes, no semicolons, 2-space indentation, trailing commas on multiline literals
- No `any`; prefer narrow local types over type assertions
- No inline comments — comments go on the line above and explain intent, not mechanics
- Imports grouped and alphabetized (built-ins, external, aliases)
- Explicit return types on exported functions
- Run `yarn lint` and `yarn typecheck` in every workspace you touch before pushing

### Security-Sensitive Code

Changes to decision receipts (`decision-receipt.ts`), auth signing, bearer auth, or audit stores
receive extra scrutiny:

- Never log HMAC secrets, bearer tokens, or password hashes
- Prefer constant-time compares for secrets
- Do not reintroduce FROST/MPC/threshold key-shard custody

## Tests

Every behavioral change needs a test. Test descriptions start with a verb
(`it("rejects http_post when denied by policy")`). Aim to keep coverage at or above the current
baseline for touched packages.

Run the suites that match your change:

```bash
yarn lint
yarn typecheck
yarn test:sdk
yarn test:server
yarn test:cli
yarn test:sdk:python
```

CI runs the same lint, typecheck, and test jobs on every pull request to `main`.

### Coverage (Codecov)

CI collects per-package `lcov` reports (`yarn coverage:collect`) and uploads them to Codecov with
monorepo flags from a single `codecov` job. Maintainers: add a `CODECOV_TOKEN` repository secret
(Codecov GitHub app / upload token) so the `codecov` job can publish. Badges in README files read
from the `main` branch once uploads succeed.

## Issues and discussion

- Bugs and enhancements: https://github.com/limetry/limetry/issues
- Questions: https://github.com/limetry/limetry/discussions
- Vulnerabilities: follow [SECURITY.md](SECURITY.md). Do not file a public issue.

## Pull Requests

Limetry uses pull requests. `main` keeps every commit between release tags, so
review happens on the branch history and on the PR before merge.

- One logical change per PR when practical
- Add or update tests for behavioral changes
- Update docs when you change public APIs (README, USAGE, website quick-start)
- Update [CHANGELOG.md](CHANGELOG.md) under Unreleased when the change is user-facing
- Link related issues
