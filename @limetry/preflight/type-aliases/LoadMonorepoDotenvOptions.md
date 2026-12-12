[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / LoadMonorepoDotenvOptions

# Type Alias: LoadMonorepoDotenvOptions

> **LoadMonorepoDotenvOptions** = `object`

Defined in: [load-dotenv.ts:14](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/load-dotenv.ts#L14)

Options for [loadMonorepoDotenv](../functions/loadMonorepoDotenv.md).

## Properties

### overload?

> `optional` **overload?**: `boolean`

Defined in: [load-dotenv.ts:24](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/load-dotenv.ts#L24)

When true, repo dotenv wins over ambient process env (debugger / shell).
Defaults to `true`.

***

### path

> **path**: `string`

Defined in: [load-dotenv.ts:19](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/load-dotenv.ts#L19)

Directory containing `.env` / `.env.local` / `.env.<NODE_ENV>` files.
Usually the monorepo root.

***

### source?

> `optional` **source?**: `NodeJS.ProcessEnv`

Defined in: [load-dotenv.ts:28](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/load-dotenv.ts#L28)

Injected env bag for `VERCEL` detection; defaults to `process.env`.
