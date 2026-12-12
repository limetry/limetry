[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / loadMonorepoDotenv

# Function: loadMonorepoDotenv()

> **loadMonorepoDotenv**(`options`): `void`

Defined in: [load-dotenv.ts:45](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/load-dotenv.ts#L45)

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
