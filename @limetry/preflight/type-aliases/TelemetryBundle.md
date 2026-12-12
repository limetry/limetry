[**Limetry v1.2.120**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / TelemetryBundle

# Type Alias: TelemetryBundle

> **TelemetryBundle** = `object`

Defined in: [probes/telemetry.ts:40](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/probes/telemetry.ts#L40)

Env checks, context lines, and probes for optional observability backends.

## Properties

### configuration

> **configuration**: `string`[]

Defined in: [probes/telemetry.ts:44](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/probes/telemetry.ts#L44)

Non-pass/fail context lines (e.g. annotated PostHog host).

***

### envChecks

> **envChecks**: [`PreflightCheck`](PreflightCheck.md)[]

Defined in: [probes/telemetry.ts:48](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/probes/telemetry.ts#L48)

Optional secret/env checks for configured backends.

***

### probes

> **probes**: [`ConnectivityProbe`](ConnectivityProbe.md)[]

Defined in: [probes/telemetry.ts:52](https://github.com/limetry/limetry/blob/9fc2c537618e228f2f9ee51d159b2e372876ffe6/packages/preflight/src/probes/telemetry.ts#L52)

Optional connectivity probes; never critical for startup.
