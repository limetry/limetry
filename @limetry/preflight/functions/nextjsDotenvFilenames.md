[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / nextjsDotenvFilenames

# Function: nextjsDotenvFilenames()

> **nextjsDotenvFilenames**(`nodeEnv?`): `string`[]

Defined in: [dotenv-files.ts:23](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/dotenv-files.ts#L23)

Dotenv basenames dotenvx loads for Next.js convention at a given `NODE_ENV`.

Order matches dotenvx `helpers/conventions.js` for `nextjs` (most specific
first). Discovery only reports files that exist.

## Parameters

### nodeEnv?

`string` \| `undefined` = `...`

Canonical env name. Defaults to ambient
  `DOTENV_ENV || NODE_ENV` only when the caller omits the argument; the body
  never re-reads `process.env`.

## Returns

`string`[]

Candidate dotenv filenames for that environment.
