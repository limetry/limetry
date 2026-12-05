[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/preflight](../README.md) / TelemetryBundle

# Type Alias: TelemetryBundle

> **TelemetryBundle** = `object`

Defined in: [probes/telemetry.ts:40](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/preflight/src/probes/telemetry.ts#L40)

Env checks, context lines, and probes for optional observability backends.

## Properties

### configuration

> **configuration**: `string`[]

Defined in: [probes/telemetry.ts:44](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/preflight/src/probes/telemetry.ts#L44)

Non-pass/fail context lines (e.g. annotated PostHog host).

***

### envChecks

> **envChecks**: [`PreflightCheck`](PreflightCheck.md)[]

Defined in: [probes/telemetry.ts:48](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/preflight/src/probes/telemetry.ts#L48)

Optional secret/env checks for configured backends.

***

### probes

> **probes**: [`ConnectivityProbe`](ConnectivityProbe.md)[]

Defined in: [probes/telemetry.ts:52](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/preflight/src/probes/telemetry.ts#L52)

Optional connectivity probes; never critical for startup.
