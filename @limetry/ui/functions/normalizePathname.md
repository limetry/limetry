[**Limetry v1.2.134**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/ui](../README.md) / normalizePathname

# Function: normalizePathname()

> **normalizePathname**(`pathname`): `string`

Defined in: [navigation/types.ts:40](https://github.com/limetry/limetry/blob/87386c37634fed62b592584dccb72def68e3efec/packages/ui/src/navigation/types.ts#L40)

Strips Expo / Next route-group segments like `/(app)` from a path.

## Parameters

### pathname

`string`

Raw router pathname that may include parenthesized groups.

## Returns

`string`

Normalized path beginning with `/`, or `"/"` when empty after stripping.
