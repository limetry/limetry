[**Limetry v1.2.134**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / resolveAppVersion

# Function: resolveAppVersion()

> **resolveAppVersion**(`env?`): [`AppVersionInfo`](../type-aliases/AppVersionInfo.md)

Defined in: [app-version.ts:171](https://github.com/limetry/limetry/blob/87386c37634fed62b592584dccb72def68e3efec/packages/sdk/src/app-version.ts#L171)

Resolves platform version + build/channel details for packages and footers.

## Parameters

### env?

`ProcessEnv` = `process.env`

Optional env bag (defaults to `process.env`).

## Returns

[`AppVersionInfo`](../type-aliases/AppVersionInfo.md)

Structured version info.
