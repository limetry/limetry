[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / listEffectiveDotenvFiles

# Function: listEffectiveDotenvFiles()

> **listEffectiveDotenvFiles**(`source?`, `cwd?`): `string`

Defined in: [dotenv-files.ts:46](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/preflight/src/dotenv-files.ts#L46)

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
