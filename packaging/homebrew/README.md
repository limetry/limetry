# Homebrew formula (source copy)

Canonical published tap: [`limetry/homebrew-tap`](https://github.com/limetry/homebrew-tap).

Install for end users:

```bash
brew install limetry/tap/limetry
```

This directory keeps a copy of `Formula/limetry.rb` in the monorepo for review.
Release automation bumps the tap (not this path) when `HOMEBREW_TAP_TOKEN` is set
on `limetry/limetry`. See `.github/workflows/bump-homebrew.yml`.

## Official `brew install limetry`

A bare install with no tap requires acceptance into
[homebrew-core](https://github.com/Homebrew/homebrew-core). Homebrew's
[notability](https://docs.brew.sh/Acceptable-Formulae) bar is typically ≥75
GitHub stars on the upstream repo. `limetry/limetry` is below that today, so
the third-party tap is the supported path.
