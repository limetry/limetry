[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sql](../README.md) / classifySql

# Function: classifySql()

> **classifySql**(`sql`): [`SqlClass`](../type-aliases/SqlClass.md)

Defined in: [classify-sql.ts:365](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sql/src/classify-sql.ts#L365)

Classify SQL text with a conservative keyword heuristic.
Not a full parser: anything not clearly a read is gated as a write or DDL,
so a read that uses a write keyword (such as `FOR UPDATE`) is over-gated.
`COPY` with a server file or program, and functions that reach server files
or other databases, are gated as DDL.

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
