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
- Nested `packages/ci/action.yml` (dogfood / path@ref compatibility; name is disambiguated)

## Actions Marketplace checklist

- [x] Public repository with **one** root `action.yml` — [limetry/limetry-ci](https://github.com/limetry/limetry-ci)
- [x] Unique `name` in metadata (*Limetry CI Privilege Gate*)
- [x] `branding.icon` / `branding.color` set (shield / orange)
- [x] Org owner accepted GitHub Marketplace Developer Agreement
- [x] Listed — https://github.com/marketplace/actions/limetry-ci-privilege-gate (CI + Security)
- [ ] Org **2FA requirement** enabled (`two_factor_requirement_enabled`)
- [x] README shows `with:` inputs and a minimal workflow
- [x] Privacy policy URL works — https://limetry.org/privacy
- [x] Support / contact — https://limetry.org/contact · hello@limetry.org
- [ ] **Verified creator** badge (Technology Partner + request) — see below
- [ ] Square **org avatar** uploaded (use `limetry-ci/branding-icon.png` — Actions branding cannot use a custom PNG; only feather icon + color)

## Verified creator / Partner certification

The Marketplace “verified creator” checkmark is **not** a separate Action review.
GitHub grants it to **partner organizations**:

1. Apply to the [GitHub Technology Partner Program](https://github.com/partners/apply.html)
   (Actions is an explicit integration path).
2. After acceptance (or in parallel), email **partnerships@github.com** and ask for the
   **verified creator badge** on org `limetry` / listing
   [limetry-ci-privilege-gate](https://github.com/marketplace/actions/limetry-ci-privilege-gate).
3. Keep org profile complete (avatar, website, contact) and ship/maintain the Action.

Qualification GitHub looks for: established company, commercially available product,
GitHub integration with clear customer value, and capacity to secure/support it.

## GitHub App listing checklist (only if you list a Cloud App)

Requirements differ from Actions ([listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app)).
Do **not** create overlapping free App + Action listings that solve the same
“gate the workflow” job.
