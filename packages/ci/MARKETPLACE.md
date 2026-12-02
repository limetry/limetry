# GitHub Marketplace readiness (`@limetry/ci`)

GitHub Marketplace has **two different product types**. Do not mix them into one
listing.

| Product | What users install | Listing entry | Docs |
| --- | --- | --- | --- |
| **GitHub Action** | `uses: owner/repo@v…` in workflows | Publish from a **release** on a public repo with root `action.yml` | [Publishing actions](https://docs.github.com/en/actions/creating-actions/publishing-actions-in-github-marketplace) |
| **GitHub App** (or OAuth app) | Install on an org/account; webhooks + API | [marketplace/new](https://github.com/marketplace/new) + [listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app) | Apps docs above |

## Canonical Action repo

**[`limetry/limetry-ci`](https://github.com/limetry/limetry-ci)** is the single Marketplace
Action. End users should use:

```yaml
- uses: limetry/limetry-ci@v1
```

This monorepo package (`packages/ci`) remains the **library + implementation**
source (`@limetry/ci` on npm). The dedicated Action repo is a thin composite that
runs that package. Do **not** Marketplace-list:

- `examples/github-actions-ci-gate` (example only)
- `.github/actions/limetry-ci-server` (internal monorepo CI)
- Nested `packages/ci/action.yml` (kept for dogfooding / path@ref compatibility)

## Actions Marketplace checklist

- [x] Public repository with **one** root `action.yml` — [limetry/limetry-ci](https://github.com/limetry/limetry-ci)
- [x] Unique `name` in metadata (*Limetry CI Privilege Gate*)
- [x] `branding.icon` / `branding.color` set (shield / orange)
- [ ] Org owner accepted [GitHub Marketplace Developer Agreement](https://docs.github.com/en/apps/github-marketplace/github-marketplace-overview/github-marketplace-developer-agreement)
- [ ] Release tagged with “Publish this Action to the GitHub Marketplace” + category (Continuous Integration / Security)
- [ ] 2FA enabled on the publishing account / org 2FA requirement
- [x] README shows `with:` inputs and a minimal workflow
- [x] Privacy policy URL works — https://limetry.org/privacy
- [x] Support / contact — https://limetry.org/contact · hello@limetry.org
- [ ] Optional: verified creator badge (partners@github.com)

## GitHub App listing checklist (only if you list a Cloud App)

Requirements differ from Actions ([listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app)).
Do **not** create overlapping free App + Action listings that solve the same
“gate the workflow” job.
