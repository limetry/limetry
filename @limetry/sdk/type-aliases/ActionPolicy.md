[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ActionPolicy

# Type Alias: ActionPolicy

> **ActionPolicy** = `object`

Defined in: [types.ts:281](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L281)

Generic action policy constraining which actions an agent may perform.

## Properties

### agent\_id

> **agent\_id**: `string`

Defined in: [types.ts:297](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L297)

Agent identity the policy governs.

***

### allowed\_action\_types

> **allowed\_action\_types**: `string`[]

Defined in: [types.ts:301](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L301)

Action types that are permitted when other rules pass.

***

### allowed\_resource\_patterns?

> `optional` **allowed\_resource\_patterns?**: `string`[]

Defined in: [types.ts:309](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L309)

Glob/pattern list of resources that are allowed.

***

### approval\_cost\_minor?

> `optional` **approval\_cost\_minor?**: `number`

Defined in: [types.ts:334](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L334)

Cost threshold (inclusive) that forces approval when intent.cost is set.

***

### audit\_mode?

> `optional` **audit\_mode?**: `"minimal"` \| `"forensics"`

Defined in: [types.ts:353](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L353)

How much intent content to retain in audit storage after secret scrubbing.
Defaults to minimal when omitted.

***

### blocked\_resource\_patterns?

> `optional` **blocked\_resource\_patterns?**: `string`[]

Defined in: [types.ts:313](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L313)

Glob/pattern list of resources that are blocked.

***

### cost\_window\_seconds?

> `optional` **cost\_window\_seconds?**: `number`

Defined in: [types.ts:344](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L344)

Window for `approval_cost_minor`. When set, the threshold applies to the
cost of this intent plus the costs allowed or held for the same policy and
resource within this many seconds.

***

### currency?

> `optional` **currency?**: `string`

Defined in: [types.ts:322](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L322)

Currency of the cost cap and approval threshold. When set with either one,
an intent cost in another currency is denied (case-insensitive).

***

### denied\_action\_types?

> `optional` **denied\_action\_types?**: `string`[]

Defined in: [types.ts:305](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L305)

Action types that are always denied.

***

### effective\_from?

> `optional` **effective\_from?**: `string`

Defined in: [types.ts:365](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L365)

Optional start of the effective window (ISO-8601).

***

### expires\_at?

> `optional` **expires\_at?**: `string` \| `null`

Defined in: [types.ts:369](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L369)

Optional end of the effective window, or `null` if open-ended.

***

### max\_cost\_minor?

> `optional` **max\_cost\_minor?**: `number`

Defined in: [types.ts:317](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L317)

Maximum allowed `intent.cost.amount_minor` when cost is present.

***

### metadata\_limits?

> `optional` **metadata\_limits?**: [`MetadataLimit`](MetadataLimit.md)[]

Defined in: [types.ts:348](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L348)

Numeric limits on metadata values that an adapter fills in.

***

### organization\_id

> **organization\_id**: `string`

Defined in: [types.ts:293](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L293)

Tenant / organization that owns the policy.

***

### policy\_id

> **policy\_id**: `string`

Defined in: [types.ts:285](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L285)

Stable identifier for this policy document.

***

### require\_approval\_action\_types?

> `optional` **require\_approval\_action\_types?**: `string`[]

Defined in: [types.ts:326](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L326)

Action types that pass allow rules but still require human approval.

***

### require\_approval\_resource\_patterns?

> `optional` **require\_approval\_resource\_patterns?**: `string`[]

Defined in: [types.ts:330](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L330)

Resource patterns that force approval when matched.

***

### require\_cost\_action\_types?

> `optional` **require\_cost\_action\_types?**: `string`[]

Defined in: [types.ts:338](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L338)

Action types that require human approval when the intent has no cost.

***

### status

> **status**: [`PolicyStatus`](PolicyStatus.md)

Defined in: [types.ts:357](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L357)

Current lifecycle status.

***

### updated\_at

> **updated\_at**: `string`

Defined in: [types.ts:361](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L361)

Last update timestamp (ISO-8601).

***

### version

> **version**: `number`

Defined in: [types.ts:289](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L289)

Monotonic policy revision number.
