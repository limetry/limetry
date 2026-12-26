[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / TransactionIntent

# Type Alias: TransactionIntent

> **TransactionIntent** = `object`

Defined in: [types.ts:381](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L381)

Payment intent subject to spending-policy evaluation.

## Properties

### agent\_id

> **agent\_id**: `string`

Defined in: [types.ts:393](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L393)

Agent that issued the intent.

***

### amount

> **amount**: [`MoneyAmount`](MoneyAmount.md)

Defined in: [types.ts:397](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L397)

Amount to transfer.

***

### category

> **category**: [`TransactionCategory`](TransactionCategory.md)

Defined in: [types.ts:405](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L405)

Spend category for reporting and policy rules.

***

### expires\_at

> **expires\_at**: `string`

Defined in: [types.ts:417](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L417)

Expiry timestamp (ISO-8601).

***

### idempotency\_key

> **idempotency\_key**: `string`

Defined in: [types.ts:425](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L425)

Caller idempotency key for safe retries.

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:385](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L385)

Unique intent identifier.

***

### issued\_at

> **issued\_at**: `string`

Defined in: [types.ts:413](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L413)

Issue timestamp (ISO-8601).

***

### memo

> **memo**: `string`

Defined in: [types.ts:409](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L409)

Short human-readable memo.

***

### metadata

> **metadata**: `Record`\<`string`, `string`\>

Defined in: [types.ts:429](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L429)

Opaque string metadata bag.

***

### nonce

> **nonce**: `number`

Defined in: [types.ts:421](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L421)

Monotonic replay nonce.

***

### payee

> **payee**: [`PayeeDescriptor`](PayeeDescriptor.md)

Defined in: [types.ts:401](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L401)

Destination merchant descriptor.

***

### policy\_id

> **policy\_id**: `string`

Defined in: [types.ts:389](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L389)

Policy document governing this intent.

***

### status

> **status**: [`IntentStatus`](IntentStatus.md)

Defined in: [types.ts:433](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L433)

Current intent lifecycle status.
