[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / TransactionIntent

# Type Alias: TransactionIntent

> **TransactionIntent** = `object`

Defined in: [types.ts:416](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L416)

Payment intent subject to spending-policy evaluation.

## Properties

### agent\_id

> **agent\_id**: `string`

Defined in: [types.ts:428](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L428)

Agent that issued the intent.

***

### amount

> **amount**: [`MoneyAmount`](MoneyAmount.md)

Defined in: [types.ts:432](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L432)

Amount to transfer.

***

### category

> **category**: [`TransactionCategory`](TransactionCategory.md)

Defined in: [types.ts:440](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L440)

Spend category for reporting and policy rules.

***

### expires\_at

> **expires\_at**: `string`

Defined in: [types.ts:452](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L452)

Expiry timestamp (ISO-8601).

***

### idempotency\_key

> **idempotency\_key**: `string`

Defined in: [types.ts:460](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L460)

Caller idempotency key for safe retries.

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:420](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L420)

Unique intent identifier.

***

### issued\_at

> **issued\_at**: `string`

Defined in: [types.ts:448](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L448)

Issue timestamp (ISO-8601).

***

### memo

> **memo**: `string`

Defined in: [types.ts:444](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L444)

Short human-readable memo.

***

### metadata

> **metadata**: `Record`\<`string`, `string`\>

Defined in: [types.ts:464](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L464)

Opaque string metadata bag.

***

### nonce

> **nonce**: `number`

Defined in: [types.ts:456](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L456)

Monotonic replay nonce.

***

### payee

> **payee**: [`PayeeDescriptor`](PayeeDescriptor.md)

Defined in: [types.ts:436](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L436)

Destination merchant descriptor.

***

### policy\_id

> **policy\_id**: `string`

Defined in: [types.ts:424](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L424)

Policy document governing this intent.

***

### status

> **status**: [`IntentStatus`](IntentStatus.md)

Defined in: [types.ts:468](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L468)

Current intent lifecycle status.
