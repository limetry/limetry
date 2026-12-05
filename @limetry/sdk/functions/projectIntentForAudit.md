[**Limetry v1.2.111**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / projectIntentForAudit

# Function: projectIntentForAudit()

> **projectIntentForAudit**(`intent`, `mode?`): [`AuditIntentProjection`](../type-aliases/AuditIntentProjection.md)

Defined in: [privacy/redact.ts:243](https://github.com/limetry/limetry/blob/5c62b6f8c6e5e01226a501207261908c4af4d87f/packages/sdk/src/privacy/redact.ts#L243)

Builds the intent payload stored in audit / authorization rows.

`minimal` drops metadata; `forensics` keeps redacted metadata.

## Parameters

### intent

[`ActionIntent`](../type-aliases/ActionIntent.md)

Original action intent.

### mode?

[`AuditMode`](../type-aliases/AuditMode.md) = `DEFAULT_AUDIT_MODE`

Audit retention mode; defaults to [DEFAULT\_AUDIT\_MODE](../variables/DEFAULT_AUDIT_MODE.md).

## Returns

[`AuditIntentProjection`](../type-aliases/AuditIntentProjection.md)

Projection suitable for persistence.
