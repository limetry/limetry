[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / EvaluationOutcome

# Type Alias: EvaluationOutcome

> **EvaluationOutcome** = `object`

Defined in: [types.ts:455](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L455)

Successful spending-policy evaluation outcome summary.

## Properties

### approved

> **approved**: `boolean`

Defined in: [types.ts:459](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L459)

Whether the intent was approved.

***

### evaluated\_at

> **evaluated\_at**: `string`

Defined in: [types.ts:467](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L467)

Evaluation timestamp (ISO-8601).

***

### intent\_id

> **intent\_id**: `string`

Defined in: [types.ts:463](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L463)

Evaluated intent identifier.

***

### remaining\_daily\_spend\_minor

> **remaining\_daily\_spend\_minor**: `number`

Defined in: [types.ts:471](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L471)

Remaining daily spend capacity in minor units after this decision.

***

### remaining\_single\_transaction\_minor

> **remaining\_single\_transaction\_minor**: `number`

Defined in: [types.ts:475](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L475)

Remaining single-transaction capacity in minor units after this decision.
