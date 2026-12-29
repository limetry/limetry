[**Limetry v1.2.136**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ChatCompletionRequest

# Type Alias: ChatCompletionRequest

> **ChatCompletionRequest** = `object`

Defined in: [types.ts:715](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L715)

Minimal chat-completion request shape accepted by [ChatCompletionClient](ChatCompletionClient.md).

## Properties

### messages

> **messages**: `Record`\<`string`, `unknown`\>[]

Defined in: [types.ts:723](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L723)

Conversation messages (provider-specific message objects).

***

### model

> **model**: `string`

Defined in: [types.ts:719](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L719)

Model identifier passed to the upstream provider.

***

### tools?

> `optional` **tools?**: `Record`\<`string`, `unknown`\>[]

Defined in: [types.ts:727](https://github.com/limetry/limetry/blob/427131ba7738a7b6f158d82461fa1b0ea7c7821a/packages/sdk/src/types.ts#L727)

Optional tool definitions offered to the model.
