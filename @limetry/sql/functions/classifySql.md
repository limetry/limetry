[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sql](../README.md) / classifySql

# Function: classifySql()

> **classifySql**(`sql`): [`SqlClass`](../type-aliases/SqlClass.md)

Defined in: [classify-sql.ts:303](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sql/src/classify-sql.ts#L303)

Classify SQL text with a conservative keyword heuristic.
Not a full parser: anything not clearly a read is gated as a write or DDL,
so a read that uses a write keyword (such as `FOR UPDATE`) is over-gated.

Text with several statements takes the strictest class among them. A read can
still call a function with side effects, which is why [SqlActionGate](../classes/SqlActionGate.md)
also runs reads in a read-only transaction.

## Parameters

### sql

`string`

Raw SQL text to classify.

## Returns

[`SqlClass`](../type-aliases/SqlClass.md)

`"read"`, `"write"`, `"ddl"`, or `"unknown"` (empty / unrecognized).
