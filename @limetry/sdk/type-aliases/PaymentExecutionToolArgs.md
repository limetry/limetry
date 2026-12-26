[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / PaymentExecutionToolArgs

# Type Alias: PaymentExecutionToolArgs

> **PaymentExecutionToolArgs** = `object`

Defined in: [types.ts:619](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L619)

Arguments for a payment-execution tool call intercepted by Limetry adapters.

## Properties

### amount\_minor

> **amount\_minor**: `number`

Defined in: [types.ts:631](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L631)

Transfer amount in minor units.

***

### category

> **category**: [`TransactionCategory`](TransactionCategory.md)

Defined in: [types.ts:643](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L643)

Spend category for the transfer.

***

### currency

> **currency**: `string`

Defined in: [types.ts:635](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L635)

ISO 4217 currency code.

***

### idempotency\_key

> **idempotency\_key**: `string`

Defined in: [types.ts:647](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L647)

Idempotency key for the tool invocation.

***

### memo

> **memo**: `string`

Defined in: [types.ts:639](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L639)

Short payment memo.

***

### merchant\_id

> **merchant\_id**: `string`

Defined in: [types.ts:623](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L623)

Destination merchant identifier.

***

### merchant\_name

> **merchant\_name**: `string`

Defined in: [types.ts:627](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L627)

Destination merchant display name.
