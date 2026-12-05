[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / resolveAppVersion

# Function: resolveAppVersion()

> **resolveAppVersion**(`env?`): [`AppVersionInfo`](../type-aliases/AppVersionInfo.md)

Defined in: [app-version.ts:169](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/app-version.ts#L169)

Resolves platform version + build/channel details for packages and footers.

## Parameters

### env?

`ProcessEnv` = `process.env`

Optional env bag (defaults to `process.env`).

## Returns

[`AppVersionInfo`](../type-aliases/AppVersionInfo.md)

Structured version info.
