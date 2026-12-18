[**Limetry v1.2.134**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / nextjsDotenvFilenames

# Function: nextjsDotenvFilenames()

> **nextjsDotenvFilenames**(`nodeEnv?`): `string`[]

Defined in: [dotenv-files.ts:23](https://github.com/limetry/limetry/blob/87386c37634fed62b592584dccb72def68e3efec/packages/preflight/src/dotenv-files.ts#L23)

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
