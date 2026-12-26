[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ActionEvaluationOutcome

# Type Alias: ActionEvaluationOutcome

> **ActionEvaluationOutcome** = `object`

Defined in: [types.ts:521](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L521)

Outcome summary for an action-policy evaluation.

## Properties

### approval\_id?

> `optional` **approval\_id?**: `string`

Defined in: [types.ts:549](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L549)

Approval workflow identifier when `decision` is `approval_required`.

***

### approved

> **approved**: `boolean`

Defined in: [types.ts:525](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L525)

Whether the action was approved (allow path).

***

### decision?

> `optional` **decision?**: [`ActionDecision`](ActionDecision.md)

Defined in: [types.ts:529](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L529)

Explicit decision enum when the server provides one.

***

### decision\_id?

> `optional` **decision\_id?**: `string`

Defined in: [types.ts:545](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L545)

Stable decision identifier for audit correlation.

***

### evaluated\_at

> **evaluated\_at**: `string`

Defined in: [types.ts:537](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L537)

Evaluation timestamp (ISO-8601).

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:533](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L533)

Evaluated intent identifier.

***

### reasons?

> `optional` **reasons?**: `string`[]

Defined in: [types.ts:541](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L541)

Human-readable reasons for the decision.
