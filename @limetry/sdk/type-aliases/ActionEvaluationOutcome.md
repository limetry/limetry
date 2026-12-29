[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ActionEvaluationOutcome

# Type Alias: ActionEvaluationOutcome

> **ActionEvaluationOutcome** = `object`

Defined in: [types.ts:556](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L556)

Outcome summary for an action-policy evaluation.

## Properties

### approval\_id?

> `optional` **approval\_id?**: `string`

Defined in: [types.ts:584](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L584)

Approval workflow identifier when `decision` is `approval_required`.

***

### approved

> **approved**: `boolean`

Defined in: [types.ts:560](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L560)

Whether the action was approved (allow path).

***

### decision?

> `optional` **decision?**: [`ActionDecision`](ActionDecision.md)

Defined in: [types.ts:564](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L564)

Explicit decision enum when the server provides one.

***

### decision\_id?

> `optional` **decision\_id?**: `string`

Defined in: [types.ts:580](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L580)

Stable decision identifier for audit correlation.

***

### evaluated\_at

> **evaluated\_at**: `string`

Defined in: [types.ts:572](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L572)

Evaluation timestamp (ISO-8601).

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:568](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L568)

Evaluated intent identifier.

***

### reasons?

> `optional` **reasons?**: `string`[]

Defined in: [types.ts:576](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L576)

Human-readable reasons for the decision.
