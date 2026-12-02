# GitHub Marketplace readiness (`@limetry/ci`)

GitHub Marketplace has **two different product types**. Do not mix them into one
listing.

| Product | What users install | Listing entry | Docs |
| --- | --- | --- | --- |
| **GitHub Action** | `uses: owner/repo@v…` in workflows | Publish from a **release** on a public repo with root `action.yml` | [Publishing actions](https://docs.github.com/en/actions/creating-actions/publishing-actions-in-github-marketplace) |
| **GitHub App** (or OAuth app) | Install on an org/account; webhooks + API | [marketplace/new](https://github.com/marketplace/new) + [listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app) | Apps docs above |

Limetry’s CI gate is an **Action** (API key → evaluate `ci_privilege` /
`deploy`). There is no Limetry GitHub App required for that flow today. A future
Cloud “approvals in GitHub” product would be a **separate** App listing, not a
second Action.

## Should we condense to one Action?

**Yes.** Ship **one** Marketplace Action for end users:

- **Canonical:** `packages/ci/action.yml` — *Limetry CI Privilege Gate*
- **Do not list:** `examples/github-actions-ci-gate` (example only)
- **Do not list:** `.github/actions/limetry-ci-server` (internal monorepo CI)

Subfolder Actions stay usable as `limetry/limetry/packages/ci@ref`, but Marketplace
only auto-lists a **single root** `action.yml` per repository. Nested metadata
files can still show up as candidates under “publish / new”, which is why the
monorepo looks like “multiple apps/extensions”.

### Recommended packaging

Prefer a **dedicated public repo** (e.g. `limetry/ci-action`) whose root is only:

- `action.yml` (copy or thin composite around `@limetry/ci`)
- `README.md`, `LICENSE`, branding assets
- Released tags (`v1`, `v1.2.108`, …)

That matches GitHub’s guidance (“single repository for the action”) and gives
users a clean `uses: limetry/ci-action@v1`. Keeping the only Marketplace Action
buried at `packages/ci` inside the monorepo blocks a proper root listing.

Until that repo exists, continue documenting:

```yaml
- uses: limetry/limetry/packages/ci@v1.2.108
```

(or `@main` for dogfooding). The composite falls back to `npx @limetry/ci` when
`dist/` is not in the checkout (`**/dist` is gitignored on `main`).

## Actions Marketplace checklist

- [ ] Public repository with **one** root `action.yml` (dedicated action repo)
- [ ] Unique `name` in metadata (not colliding with another Marketplace Action)
- [ ] `branding.icon` / `branding.color` set (already: shield / orange)
- [ ] Org owner accepted [GitHub Marketplace Developer Agreement](https://docs.github.com/en/apps/github-marketplace/github-marketplace-overview/github-marketplace-developer-agreement)
- [ ] Release tagged with “Publish this Action to the GitHub Marketplace” + category
- [ ] 2FA enabled on the publishing account
- [ ] README shows `with:` inputs and a minimal workflow
- [x] Privacy policy URL works — https://limetry.org/privacy
- [x] Support / contact — https://limetry.org/contact
- [ ] Optional: verified creator badge (partners@github.com) — org `limetry` is not verified yet

## GitHub App listing checklist (only if you list a Cloud App)

Requirements differ from Actions ([listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app)):

- [ ] App owned by the **limetry** org (owners only can submit listings)
- [ ] Privacy policy + working support link/email on the listing
- [ ] Pricing plan selected (free is fine)
- [ ] App provides value beyond auth; Marketplace webhook events for plan changes
- [ ] Org profile contact/blog filled in (currently empty on `limetry`)
- [ ] Paid plans: publisher verification, ≥100 GitHub App installs, purchase event handling, monthly + annual billing

Do **not** create overlapping free App + Action listings that solve the same
“gate the workflow” job — one Action for Actions users; add an App later only for
installable Cloud features (org webhooks, Checks API, PR status, etc.).
