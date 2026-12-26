[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ChatCompletionRequest

# Type Alias: ChatCompletionRequest

> **ChatCompletionRequest** = `object`

Defined in: [types.ts:680](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L680)

Minimal chat-completion request shape accepted by [ChatCompletionClient](ChatCompletionClient.md).

## Properties

### messages

> **messages**: `Record`\<`string`, `unknown`\>[]

Defined in: [types.ts:688](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L688)

Conversation messages (provider-specific message objects).

***

### model

> **model**: `string`

Defined in: [types.ts:684](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L684)

Model identifier passed to the upstream provider.

***

### tools?

> `optional` **tools?**: `Record`\<`string`, `unknown`\>[]

Defined in: [types.ts:692](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L692)

Optional tool definitions offered to the model.
