[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / runPreflight

# Function: runPreflight()

> **runPreflight**(`options`): `Promise`\<[`PreflightCheck`](../type-aliases/PreflightCheck.md)[]\>

Defined in: [run.ts:78](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/run.ts#L78)

Runs env checks + optional connectivity probes, prints the banner, and throws
when blocking required checks fail under `failHard`.

Side effects: writes one structured preflight banner log whose closing block
includes listen URLs and `preflight.complete`.

## Parameters

### options

[`RunPreflightOptions`](../type-aliases/RunPreflightOptions.md)

Product name, checks, probes, and runtime policy overrides.

## Returns

`Promise`\<[`PreflightCheck`](../type-aliases/PreflightCheck.md)[]\>

All env and connectivity [PreflightCheck](../type-aliases/PreflightCheck.md) rows evaluated.

## Throws

Error When one or more blocking required checks fail and `failHard` is true.
