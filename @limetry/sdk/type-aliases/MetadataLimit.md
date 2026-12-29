[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / MetadataLimit

# Type Alias: MetadataLimit

> **MetadataLimit** = `object`

Defined in: [types.ts:259](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L259)

Numeric limit on one metadata value, such as a discount percentage.

Use it only for keys that trusted adapter code writes. An intent without the
key needs approval, and a value that is not a non-negative number is denied.

## Properties

### action\_types

> **action\_types**: `string`[]

Defined in: [types.ts:263](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L263)

Action types the limit applies to.

***

### approval\_at?

> `optional` **approval\_at?**: `number`

Defined in: [types.ts:275](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L275)

Smallest value that needs human approval.

***

### key

> **key**: `string`

Defined in: [types.ts:267](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L267)

Metadata key that holds the number.

***

### max?

> `optional` **max?**: `number`

Defined in: [types.ts:271](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L271)

Largest value that is not denied.
