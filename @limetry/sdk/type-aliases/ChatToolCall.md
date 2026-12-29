[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ChatToolCall

# Type Alias: ChatToolCall

> **ChatToolCall** = `object`

Defined in: [types.ts:688](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L688)

OpenAI-style chat tool call attached to a completion message.

## Properties

### function

> **function**: `object`

Defined in: [types.ts:700](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L700)

Function name and JSON-encoded argument string.

#### arguments

> **arguments**: `string`

JSON string of function arguments.

#### name

> **name**: `string`

Registered tool / function name.

***

### id

> **id**: `string`

Defined in: [types.ts:692](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L692)

Tool call identifier.

***

### type

> **type**: `"function"`

Defined in: [types.ts:696](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L696)

Discriminator; currently always `"function"`.
