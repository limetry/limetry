[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / EvaluationOutcome

# Type Alias: EvaluationOutcome

> **EvaluationOutcome** = `object`

Defined in: [types.ts:490](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L490)

Successful spending-policy evaluation outcome summary.

## Properties

### approved

> **approved**: `boolean`

Defined in: [types.ts:494](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L494)

Whether the intent was approved.

***

### evaluated\_at

> **evaluated\_at**: `string`

Defined in: [types.ts:502](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L502)

Evaluation timestamp (ISO-8601).

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:498](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L498)

Evaluated intent identifier.

***

### remaining\_daily\_spend\_minor

> **remaining\_daily\_spend\_minor**: `number`

Defined in: [types.ts:506](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L506)

Remaining daily spend capacity in minor units after this decision.

***

### remaining\_single\_transaction\_minor

> **remaining\_single\_transaction\_minor**: `number`

Defined in: [types.ts:510](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L510)

Remaining single-transaction capacity in minor units after this decision.
