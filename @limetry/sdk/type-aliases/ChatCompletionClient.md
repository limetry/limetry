[**Limetry v1.2.135**](../../../README.md)

***

[Limetry](../../../README.md) / [@limetry/sdk](../README.md) / ChatCompletionClient

# Type Alias: ChatCompletionClient

> **ChatCompletionClient** = `object`

Defined in: [types.ts:726](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L726)

Narrow OpenAI-compatible client surface used to intercept payment tool calls.

## Properties

### chat

> **chat**: `object`

Defined in: [types.ts:730](https://github.com/limetry/limetry/blob/c698df5a8bcd5eedb2deb51d6d772b60f61d6a9a/packages/sdk/src/types.ts#L730)

Chat API namespace.

#### completions

> **completions**: `object`

Completions API namespace.

##### completions.create

> **create**: (`request`) => `Promise`\<[`ChatCompletionResponse`](ChatCompletionResponse.md)\>

Creates a chat completion for the given request.

###### Parameters

###### request

[`ChatCompletionRequest`](ChatCompletionRequest.md)

Chat completion request payload.

###### Returns

`Promise`\<[`ChatCompletionResponse`](ChatCompletionResponse.md)\>

Promise resolving to the provider response.
