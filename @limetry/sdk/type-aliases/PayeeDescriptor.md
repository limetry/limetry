[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / PayeeDescriptor

# Type Alias: PayeeDescriptor

> **PayeeDescriptor** = `object`

Defined in: [types.ts:380](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L380)

Payee identity attached to a payment [TransactionIntent](TransactionIntent.md).

## Properties

### mcc\_code

> **mcc\_code**: `string` \| `null`

Defined in: [types.ts:392](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L392)

Merchant Category Code, or `null` when unknown.

***

### merchant\_id

> **merchant\_id**: `string`

Defined in: [types.ts:384](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L384)

Merchant identifier used for allow/block matching.

***

### merchant\_name

> **merchant\_name**: `string`

Defined in: [types.ts:388](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L388)

Human-readable merchant name.

***

### routing\_hint

> **routing\_hint**: `string` \| `null`

Defined in: [types.ts:396](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L396)

Optional rail / routing hint for the payment processor.
