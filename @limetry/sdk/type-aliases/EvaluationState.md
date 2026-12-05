[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / EvaluationState

# Type Alias: EvaluationState

> **EvaluationState** = `object`

Defined in: [types.ts:436](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/types.ts#L436)

Opaque engine state returned alongside spending evaluations.

Shape is engine-defined; clients should treat fields as pass-through.

## Properties

### replay\_store

> **replay\_store**: `Record`\<`string`, `unknown`\>

Defined in: [types.ts:444](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/types.ts#L444)

Replay-store snapshot from the evaluating engine.

***

### velocity\_ledger

> **velocity\_ledger**: `Record`\<`string`, `unknown`\>

Defined in: [types.ts:440](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/types.ts#L440)

Velocity ledger snapshot from the evaluating engine.
