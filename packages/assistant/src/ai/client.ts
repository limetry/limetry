import { generateText, Output, streamText } from "ai"
import { z } from "zod"

import { bedrockRegion } from "../bedrock-converse.js"
import type { AssistantEnv } from "../env.js"
import type { AssistantChatRequest, AssistantSource } from "../types.js"
import {
  type LlmContext,
  type LlmProvider,
  type ResolvedLlmTarget,
  resolveLlmTarget,
  type TokenUsage,
} from "./models.js"
import { startGenerationObservation } from "./telemetry.js"

type TextRequest = {
  system: string
  message: string
  sources?: AssistantSource[]
  history?: AssistantChatRequest["history"]
}

type TextResult = {
  text: string
  provider: LlmProvider
  model: string
  usage?: TokenUsage
}

type ObjectRequest<T extends z.ZodType> = {
  system: string
  prompt: string
  schema: T
  schemaName: string
  schemaDescription?: string
  maxTokens?: number
  reasoningEffort?: "low" | "medium" | "high"
}

function messagesFor(request: TextRequest): Array<{
  role: "user" | "assistant"
  content: string
}> {
  const sourceText = request.sources?.length
    ? request.sources
      .map((source, index) => `[${index + 1}] ${source.title} (${source.sourcePath})\n${source.snippet}`)
      .join("\n\n")
    : "(no sources retrieved)"
  return [
    ...(request.history ?? []).map((turn) => ({
      role: turn.role,
      content: turn.content,
    })),
    {
      role: "user" as const,
      content: `Question:\n${request.message}\n\nSources:\n${sourceText}`,
    },
  ]
}

function usageFrom(value: unknown): TokenUsage | undefined {
  if (!value || typeof value !== "object") {
    return undefined
  }
  const raw = value as Record<string, unknown>
  const inputTokens = typeof raw.inputTokens === "number"
    ? raw.inputTokens
    : typeof raw.promptTokens === "number" ? raw.promptTokens : undefined
  const outputTokens = typeof raw.outputTokens === "number"
    ? raw.outputTokens
    : typeof raw.completionTokens === "number" ? raw.completionTokens : undefined
  const totalTokens = typeof raw.totalTokens === "number"
    ? raw.totalTokens
    : inputTokens !== undefined && outputTokens !== undefined
      ? inputTokens + outputTokens
      : undefined
  if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) {
    return undefined
  }
  return {
    inputTokens,
    outputTokens,
    totalTokens,
    cacheReadInputTokens: typeof raw.cacheReadInputTokens === "number"
      ? raw.cacheReadInputTokens
      : undefined,
    cacheCreationInputTokens: typeof raw.cacheCreationInputTokens === "number"
      ? raw.cacheCreationInputTokens
      : undefined,
  }
}

function modelForSdk(env: AssistantEnv, target: ResolvedLlmTarget): unknown {
  if (target.provider === "anthropic") {
    return import("@ai-sdk/anthropic").then(({ createAnthropic }) => (
      createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })(target.model)
    ))
  }
  return import("@ai-sdk/openai").then(({ createOpenAI }) => (
    createOpenAI({ apiKey: env.OPENAI_API_KEY })(target.model)
  ))
}

async function generatePortableText(
  env: AssistantEnv,
  target: ResolvedLlmTarget,
  request: TextRequest,
): Promise<{ text: string, usage?: TokenUsage }> {
  const model = await modelForSdk(env, target)
  const result = await generateText({
    model: model as never,
    system: request.system,
    messages: messagesFor(request),
  })
  return { text: result.text, usage: usageFrom(result.usage) }
}

async function generateBedrockText(
  env: AssistantEnv,
  target: ResolvedLlmTarget,
  request: TextRequest,
): Promise<{ text: string, usage?: TokenUsage }> {
  const { BedrockRuntimeClient, ConverseCommand } = await import(
    "@aws-sdk/client-bedrock-runtime"
  )
  const result = await new BedrockRuntimeClient({ region: bedrockRegion(env) }).send(
    new ConverseCommand({
      modelId: target.model,
      system: [{ text: request.system }],
      messages: messagesFor(request).map((message) => ({
        role: message.role,
        content: [{ text: message.content }],
      })),
    }),
  )
  const text = (result.output?.message?.content ?? [])
    .map((block) => ("text" in block ? block.text ?? "" : ""))
    .join("")
    .trim()
  return { text, usage: usageFrom(result.usage) }
}

export async function generateLlmText(
  env: AssistantEnv,
  context: LlmContext,
  request: TextRequest,
): Promise<TextResult | null> {
  const target = resolveLlmTarget(env, context)
  if (!target) {
    return null
  }
  const observation = startGenerationObservation(env, {
    context,
    provider: target.provider,
    model: target.model,
  })
  try {
    const result = target.provider === "bedrock"
      ? await generateBedrockText(env, target, request)
      : await generatePortableText(env, target, request)
    observation.finish(result.text, result.usage)
    return { ...result, provider: target.provider, model: target.model }
  } catch (error) {
    observation.fail(error)
    throw error
  }
}

export async function streamLlmText(
  env: AssistantEnv,
  context: LlmContext,
  request: TextRequest,
): Promise<{
  textStream: AsyncIterable<string>
  provider: LlmProvider
  model: string
} | null> {
  const target = resolveLlmTarget(env, context)
  if (!target) {
    return null
  }
  const observation = startGenerationObservation(env, {
    context,
    provider: target.provider,
    model: target.model,
    streaming: true,
  })
  try {
    if (target.provider === "bedrock") {
      const { BedrockRuntimeClient, ConverseStreamCommand } = await import(
        "@aws-sdk/client-bedrock-runtime"
      )
      const result = await new BedrockRuntimeClient({ region: bedrockRegion(env) }).send(
        new ConverseStreamCommand({
          modelId: target.model,
          system: [{ text: request.system }],
          messages: messagesFor(request).map((message) => ({
            role: message.role,
            content: [{ text: message.content }],
          })),
        }),
      )
      if (!result.stream) {
        observation.finish("")
        return null
      }
      const stream = result.stream
      async function* textStream(): AsyncIterable<string> {
        const parts: string[] = []
        try {
          for await (const event of stream) {
            const delta = event.contentBlockDelta?.delta
            if (delta && "text" in delta && delta.text) {
              parts.push(delta.text)
              yield delta.text
            }
          }
          observation.finish(parts.join(""))
        } catch (error) {
          observation.fail(error)
          throw error
        }
      }
      return { textStream: textStream(), provider: target.provider, model: target.model }
    }

    const model = await modelForSdk(env, target)
    const result = streamText({
      model: model as never,
      system: request.system,
      messages: messagesFor(request),
    })
    async function* textStream(): AsyncIterable<string> {
      const parts: string[] = []
      try {
        for await (const delta of result.textStream) {
          parts.push(delta)
          yield delta
        }
        observation.finish(parts.join(""), usageFrom(await result.usage))
      } catch (error) {
        observation.fail(error)
        throw error
      }
    }
    return { textStream: textStream(), provider: target.provider, model: target.model }
  } catch (error) {
    observation.fail(error)
    throw error
  }
}

export async function generateLlmObject<T extends z.ZodType>(
  env: AssistantEnv,
  context: LlmContext,
  request: ObjectRequest<T>,
): Promise<{
  object: z.output<T>
  provider: LlmProvider
  model: string
  usage?: TokenUsage
}> {
  const target = resolveLlmTarget(env, context)
  if (!target) {
    throw new Error(`No LLM provider configured for ${context}`)
  }
  const observation = startGenerationObservation(env, {
    context,
    provider: target.provider,
    model: target.model,
  })
  try {
    if (target.provider !== "bedrock") {
      const model = await modelForSdk(env, target)
      const result = await generateText({
        model: model as never,
        system: request.system,
        prompt: request.prompt,
        maxOutputTokens: request.maxTokens,
        ...(target.provider === "anthropic" && request.reasoningEffort
          ? { providerOptions: { anthropic: { effort: request.reasoningEffort } } }
          : {}),
        output: Output.object({ schema: request.schema }),
      })
      if (!result.output) {
        throw new Error("LLM returned no structured output")
      }
      const object = request.schema.parse(result.output)
      const usage = usageFrom(result.usage)
      observation.finish(object, usage)
      return { object, provider: target.provider, model: target.model, usage }
    }

    const { BedrockRuntimeClient, ConverseCommand } = await import(
      "@aws-sdk/client-bedrock-runtime"
    )
    const result = await new BedrockRuntimeClient({ region: bedrockRegion(env) }).send(
      new ConverseCommand({
        modelId: target.model,
        system: [{ text: request.system }],
        messages: [{ role: "user", content: [{ text: request.prompt }] }],
        toolConfig: {
          tools: [{
            toolSpec: {
              name: request.schemaName,
              description: request.schemaDescription,
              inputSchema: { json: z.toJSONSchema(request.schema) as never },
            },
          }],
          toolChoice: { tool: { name: request.schemaName } },
        },
      }),
    )
    if (result.stopReason === "guardrail_intervened" || result.stopReason === "content_filtered") {
      throw new Error(`Bedrock structured output stopped: ${result.stopReason}`)
    }
    const toolUse = (result.output?.message?.content ?? [])
      .find((block) => "toolUse" in block)?.toolUse
    if (!toolUse?.input) {
      throw new Error("Bedrock returned no structured output")
    }
    const object = request.schema.parse(toolUse.input)
    const usage = usageFrom(result.usage)
    observation.finish(object, usage)
    return { object, provider: target.provider, model: target.model, usage }
  } catch (error) {
    observation.fail(error)
    throw error
  }
}
