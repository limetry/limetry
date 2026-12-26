[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / PayeeDescriptor

# Type Alias: PayeeDescriptor

> **PayeeDescriptor** = `object`

Defined in: [types.ts:345](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L345)

Payee identity attached to a payment [TransactionIntent](TransactionIntent.md).

## Properties

### mcc\_code

> **mcc\_code**: `string` \| `null`

Defined in: [types.ts:357](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L357)

Merchant Category Code, or `null` when unknown.

***

### merchant\_id

> **merchant\_id**: `string`

Defined in: [types.ts:349](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L349)

Merchant identifier used for allow/block matching.

***

### merchant\_name

> **merchant\_name**: `string`

Defined in: [types.ts:353](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L353)

Human-readable merchant name.

***

### routing\_hint

> **routing\_hint**: `string` \| `null`

Defined in: [types.ts:361](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L361)

Optional rail / routing hint for the payment processor.
