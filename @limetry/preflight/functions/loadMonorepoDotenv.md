[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / loadMonorepoDotenv

# Function: loadMonorepoDotenv()

> **loadMonorepoDotenv**(`options`): `void`

Defined in: [load-dotenv.ts:45](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/preflight/src/load-dotenv.ts#L45)

Loads dotenv files via `@dotenvx/dotenvx` with `convention: "nextjs"`.

In `NODE_ENV=development` this loads `.env`, `.env.local`, and
`.env.development*` — not `.env.production`.

`@dotenvx/dotenvx` is an optional peer; when missing, this is a no-op so
published consumers without dotenvx still import `@limetry/preflight`.

## Parameters

### options

[`LoadMonorepoDotenvOptions`](../type-aliases/LoadMonorepoDotenvOptions.md)

Repo root path and overload policy.

## Returns

`void`

Nothing.
