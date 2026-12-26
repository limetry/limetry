[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / countCommitsSincePush

# Function: countCommitsSincePush()

> **countCommitsSincePush**(`cwd`): `number`

Defined in: [dev-version.ts:29](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/preflight/src/dev-version.ts#L29)

Counts commits on HEAD that are not on the upstream / origin tip.

## Parameters

### cwd

`string`

Git working tree (usually the stack repo root).

## Returns

`number`

Non-negative ahead count, or `0` when git is unavailable.
