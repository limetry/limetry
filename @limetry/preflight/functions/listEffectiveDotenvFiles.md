[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / listEffectiveDotenvFiles

# Function: listEffectiveDotenvFiles()

> **listEffectiveDotenvFiles**(`source?`, `cwd?`): `string`

Defined in: [dotenv-files.ts:25](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/preflight/src/dotenv-files.ts#L25)

Human-readable list of dotenv files that dotenvx would load from `cwd` upward,
or a Vercel note when `source.VERCEL` is set.

## Parameters

### source?

`ProcessEnv` = `process.env`

Injected env bag (checks `VERCEL`); defaults to `process.env` at call site.

### cwd?

`string` = `...`

Starting directory for upward dotenv discovery; defaults to `process.cwd()`.

## Returns

`string`

Comma-separated relative paths, a Vercel note, or `"none (process.env only)"`.
