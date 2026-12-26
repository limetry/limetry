[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ChatToolCall

# Type Alias: ChatToolCall

> **ChatToolCall** = `object`

Defined in: [types.ts:653](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L653)

OpenAI-style chat tool call attached to a completion message.

## Properties

### function

> **function**: `object`

Defined in: [types.ts:665](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L665)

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

Defined in: [types.ts:657](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L657)

Tool call identifier.

***

### type

> **type**: `"function"`

Defined in: [types.ts:661](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L661)

Discriminator; currently always `"function"`.
