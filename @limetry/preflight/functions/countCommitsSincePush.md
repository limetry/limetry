[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / countCommitsSincePush

# Function: countCommitsSincePush()

> **countCommitsSincePush**(`cwd`): `number`

Defined in: [dev-version.ts:29](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/dev-version.ts#L29)

Counts commits on HEAD that are not on the upstream / origin tip.

## Parameters

### cwd

`string`

Git working tree (usually the stack repo root).

## Returns

`number`

Non-negative ahead count, or `0` when git is unavailable.
