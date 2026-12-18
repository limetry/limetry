[**Limetry v1.2.134**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / listEffectiveDotenvFiles

# Function: listEffectiveDotenvFiles()

> **listEffectiveDotenvFiles**(`source?`, `cwd?`): `string`

Defined in: [dotenv-files.ts:46](https://github.com/limetry/limetry/blob/87386c37634fed62b592584dccb72def68e3efec/packages/preflight/src/dotenv-files.ts#L46)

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
