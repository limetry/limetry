[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sql](../README.md) / SqlGateOptions

# Type Alias: SqlGateOptions

> **SqlGateOptions** = `object`

Defined in: [gate.ts:24](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L24)

Construction options for [SqlActionGate](../classes/SqlActionGate.md).

## Properties

### agentId?

> `optional` **agentId?**: `string`

Defined in: [gate.ts:48](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L48)

Agent id recorded on intents; defaults to `sql_agent`.

***

### apiKey

> **apiKey**: `string`

Defined in: [gate.ts:32](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L32)

Limetry API key / bearer token.

***

### baseUrl?

> `optional` **baseUrl?**: `string`

Defined in: [gate.ts:36](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L36)

Limetry API base URL.

***

### connectionString

> **connectionString**: `string`

Defined in: [gate.ts:28](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L28)

Postgres connection string; never returned to callers.

***

### dryRun?

> `optional` **dryRun?**: `boolean`

Defined in: [gate.ts:56](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L56)

Dry-run mode; defaults to `true`. When on, individual calls cannot turn it off.

***

### fetch?

> `optional` **fetch?**: *typeof* `globalThis.fetch`

Defined in: [gate.ts:60](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L60)

Optional fetch implementation for tests.

***

### policyId

> **policyId**: `string`

Defined in: [gate.ts:44](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L44)

ActionPolicy id used for every SQL intent.

***

### queryRunner?

> `optional` **queryRunner?**: (`sql`, `sqlClass`) => `Promise`\<`unknown`\>

Defined in: [gate.ts:67](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L67)

Optional query runner that replaces the default `pg.Client` path.

The runner must enforce single statements and read-only reads itself, for
example by running statements classed `read` in a read-only transaction.

#### Parameters

##### sql

`string`

##### sqlClass

[`SqlClass`](SqlClass.md)

#### Returns

`Promise`\<`unknown`\>

***

### resourceLabel?

> `optional` **resourceLabel?**: `string`

Defined in: [gate.ts:52](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L52)

Resource label on the ActionIntent; defaults to `postgres://*`.

***

### tenantId?

> `optional` **tenantId?**: `string`

Defined in: [gate.ts:40](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L40)

Tenant id for multi-tenant evaluation.
