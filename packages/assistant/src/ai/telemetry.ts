import { LangfuseSpanProcessor } from "@langfuse/otel"
import {
  propagateAttributes,
  setLangfuseTracerProvider,
  startActiveObservation,
  startObservation,
} from "@langfuse/tracing"
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node"

import type { AssistantEnv } from "../env.js"
import type { AiTelemetryContext, LlmProvider, TokenUsage } from "./models.js"

type Observation = {
  update: (value: Record<string, unknown>) => void
  end: () => void
}

type TelemetryState = {
  provider: NodeTracerProvider
  processor: LangfuseSpanProcessor
}

let state: TelemetryState | undefined

function telemetryEnabled(env: AssistantEnv): boolean {
  return Boolean(env.LANGFUSE_PUBLIC_KEY && env.LANGFUSE_SECRET_KEY)
}

export function ensureAiTelemetry(env: AssistantEnv): boolean {
  if (!telemetryEnabled(env)) {
    return false
  }
  if (state) {
    return true
  }
  try {
    const processor = new LangfuseSpanProcessor({
      publicKey: env.LANGFUSE_PUBLIC_KEY,
      secretKey: env.LANGFUSE_SECRET_KEY,
      baseUrl: env.LANGFUSE_BASE_URL || "https://us.cloud.langfuse.com",
      environment: env.LANGFUSE_ENVIRONMENT || "development",
      exportMode: "immediate",
    })
    const provider = new NodeTracerProvider({
      spanProcessors: [processor],
    })
    provider.register()
    setLangfuseTracerProvider(provider)
    state = { provider, processor }
    return true
  } catch (error) {
    console.warn("[assistant] Langfuse telemetry unavailable", error)
    return false
  }
}

export async function traceSpan<T>(
  env: AssistantEnv,
  name: string,
  input: {
    context: AiTelemetryContext
    provider?: LlmProvider
    model?: string
    tags?: string[]
    metadata?: Record<string, unknown>
  },
  fn: () => Promise<T>,
): Promise<T> {
  if (!ensureAiTelemetry(env)) {
    return fn()
  }
  try {
    return await propagateAttributes({
      metadata: {
        context: input.context,
        ...(input.provider ? { provider: input.provider } : {}),
        ...(input.model ? { model: input.model } : {}),
        ...(input.metadata ?? {}),
      },
      tags: [input.context, ...(input.tags ?? [])],
      environment: env.LANGFUSE_ENVIRONMENT || "development",
    }, () => startActiveObservation(name, async (observation) => {
      try {
        observation.update({
          input: input.metadata ?? {},
          metadata: {
            context: input.context,
            ...(input.provider ? { provider: input.provider } : {}),
            ...(input.model ? { model: input.model } : {}),
          },
        })
        return await fn()
      } finally {
        observation.end()
      }
    }))
  } catch (error) {
    console.warn("[assistant] Langfuse span failed", error)
    return fn()
  }
}

export function startGenerationObservation(
  env: AssistantEnv,
  input: {
    context: AiTelemetryContext
    provider: LlmProvider
    model: string
    streaming?: boolean
  },
): {
  finish: (output: unknown, usage?: TokenUsage) => void
  fail: (error: unknown) => void
} {
  if (!ensureAiTelemetry(env)) {
    return { finish: () => undefined, fail: () => undefined }
  }
  let observation: Observation | undefined
  try {
    observation = startObservation(
      `${input.context}.generation`,
      {
        model: input.model,
        input: { context: input.context },
        metadata: {
          context: input.context,
          provider: input.provider,
          model: input.model,
          streaming: Boolean(input.streaming),
        },
      },
      { asType: "generation" },
    ) as unknown as Observation
  } catch (error) {
    console.warn("[assistant] Langfuse generation unavailable", error)
  }
  return {
    finish: (output, usage) => {
      if (!observation) {
        return
      }
      try {
        observation.update({
          output,
          ...(usage ? {
            usageDetails: {
              input: usage.inputTokens,
              output: usage.outputTokens,
              total: usage.totalTokens,
              cache_read_input_tokens: usage.cacheReadInputTokens,
              cache_creation_input_tokens: usage.cacheCreationInputTokens,
            },
          } : {}),
        })
        observation.end()
      } catch (error) {
        console.warn("[assistant] Langfuse generation update failed", error)
      }
    },
    fail: (error) => {
      if (!observation) {
        return
      }
      try {
        observation.update({ level: "ERROR", statusMessage: String(error) })
        observation.end()
      } catch (updateError) {
        console.warn("[assistant] Langfuse generation error failed", updateError)
      }
    },
  }
}

export async function flushAiTelemetry(timeoutMs = 2_000): Promise<void> {
  if (!state) {
    return
  }
  await Promise.race([
    state.processor.forceFlush().catch((error) => {
      console.warn("[assistant] Langfuse flush failed", error)
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ])
}

export async function shutdownAiTelemetry(timeoutMs = 2_000): Promise<void> {
  if (!state) {
    return
  }
  const current = state
  state = undefined
  setLangfuseTracerProvider(null)
  await Promise.race([
    current.provider.shutdown().catch((error) => {
      console.warn("[assistant] Langfuse shutdown failed", error)
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ])
}
