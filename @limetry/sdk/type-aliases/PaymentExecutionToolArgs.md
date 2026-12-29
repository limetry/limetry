[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / PaymentExecutionToolArgs

# Type Alias: PaymentExecutionToolArgs

> **PaymentExecutionToolArgs** = `object`

Defined in: [types.ts:654](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L654)

Arguments for a payment-execution tool call intercepted by Limetry adapters.

## Properties

### amount\_minor

> **amount\_minor**: `number`

Defined in: [types.ts:666](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L666)

Transfer amount in minor units.

***

### category

> **category**: [`TransactionCategory`](TransactionCategory.md)

Defined in: [types.ts:678](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L678)

Spend category for the transfer.

***

### currency

> **currency**: `string`

Defined in: [types.ts:670](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L670)

ISO 4217 currency code.

***

### idempotency\_key

> **idempotency\_key**: `string`

Defined in: [types.ts:682](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L682)

Idempotency key for the tool invocation.

***

### memo

> **memo**: `string`

Defined in: [types.ts:674](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L674)

Short payment memo.

***

### merchant\_id

> **merchant\_id**: `string`

Defined in: [types.ts:658](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L658)

Destination merchant identifier.

***

### merchant\_name

> **merchant\_name**: `string`

Defined in: [types.ts:662](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L662)

Destination merchant display name.
