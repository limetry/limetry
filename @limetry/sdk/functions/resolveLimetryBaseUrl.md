[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / resolveLimetryBaseUrl

# Function: resolveLimetryBaseUrl()

> **resolveLimetryBaseUrl**(`source?`, `override?`): `string`

Defined in: [urls.ts:52](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/sdk/src/urls.ts#L52)

Resolves the Limetry API base URL from env or Cloud production default.

## Parameters

### source?

`ProcessEnv` = `process.env`

Environment map; defaults to `process.env`.

### override?

`string`

Explicit base URL that wins over env.

## Returns

`string`

Origin without a trailing slash.
