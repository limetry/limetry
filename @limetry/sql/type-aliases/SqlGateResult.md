[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sql](../README.md) / SqlGateResult

# Type Alias: SqlGateResult

> **SqlGateResult** = `object`

Defined in: [gate.ts:73](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L73)

Result of classify + evaluate + optional execute.

## Properties

### dryRun

> **dryRun**: `boolean`

Defined in: [gate.ts:89](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L89)

Whether this call ran in dry-run mode.

***

### evaluation

> **evaluation**: `OkActionEvaluation`

Defined in: [gate.ts:85](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L85)

Successful remote evaluation response.

***

### executed

> **executed**: `boolean`

Defined in: [gate.ts:93](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L93)

`true` only when `execute` was requested, dry-run was false, and decision was `allow`.

***

### intent

> **intent**: [`ActionIntent`](../../sdk/type-aliases/ActionIntent.md)

Defined in: [gate.ts:81](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L81)

ActionIntent submitted for evaluation.

***

### rows?

> `optional` **rows?**: `unknown`

Defined in: [gate.ts:97](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L97)

Query result payload when `executed` is true.

***

### sqlClass

> **sqlClass**: [`SqlClass`](SqlClass.md)

Defined in: [gate.ts:77](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/gate.ts#L77)

Heuristic SQL class for the statement.
