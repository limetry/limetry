[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / listEffectiveDotenvFiles

# Function: listEffectiveDotenvFiles()

> **listEffectiveDotenvFiles**(`source?`, `cwd?`): `string`

Defined in: [dotenv-files.ts:46](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/preflight/src/dotenv-files.ts#L46)

Human-readable list of dotenv files that dotenvx would load from `cwd` upward
for the current Next.js convention env, or a Vercel note when `source.VERCEL`
is set.

## Parameters

### source?

`ProcessEnv` = `process.env`

Injected env bag (`VERCEL`, `NODE_ENV`, `DOTENV_ENV`).

### cwd?

`string` = `...`

Starting directory for upward dotenv discovery; defaults to `process.cwd()`.

## Returns

`string`

Comma-separated relative paths, a Vercel note, or `"none (process.env only)"`.
