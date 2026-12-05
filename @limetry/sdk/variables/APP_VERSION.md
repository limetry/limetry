[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / APP\_VERSION

# ~~Variable: APP\_VERSION~~

> `const` **APP\_VERSION**: `string` = `packageJson.version`

Defined in: [app-version.ts:28](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/app-version.ts#L28)

Bare product semver from package.json (e.g. `1.2.92`).

Kept for published `@limetry/cli` / `@limetry/mcp` builds that still import
`APP_VERSION`. Prefer [AppVersion](../functions/AppVersion.md) in new code.

## Deprecated

Use [AppVersion](../functions/AppVersion.md) (`v`-prefixed label) instead.
