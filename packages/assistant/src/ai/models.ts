import type { AssistantEnv } from "../env.js"
import { hasAwsCredentials } from "../env.js"

export type LlmContext = "ask" | "grader"
export type AiTelemetryContext = LlmContext | "embed" | "kb"
export type LlmProvider = "anthropic" | "openai" | "bedrock"
export type LlmProviderSetting = "auto" | LlmProvider

export type TokenUsage = {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  cacheReadInputTokens?: number
  cacheCreationInputTokens?: number
}

export type ResolvedLlmTarget = {
  provider: LlmProvider
  model: string
}

export const DEFAULT_SONNET_BEDROCK_MODEL = "us.anthropic.claude-sonnet-4-6"
export const DEFAULT_SONNET_ANTHROPIC_MODEL = "claude-sonnet-4-6"
export const DEFAULT_OPENAI_CHAT_MODEL = "gpt-4o-mini"
export const DEFAULT_OPENAI_GRADER_MODEL = "gpt-4o"

function isAnthropicModel(model: string): boolean {
  return /(?:^|\.)(?:claude|anthropic)/i.test(model)
}

function isOpenAiModel(model: string): boolean {
  return /^(?:gpt|o[134](?:-|$)|chatgpt)/i.test(model)
}

export function normalizeModelForProvider(
  model: string,
  provider: LlmProvider,
): string {
  const trimmed = model.trim()
  if (!trimmed) {
    throw new Error(`Model is required for provider ${provider}`)
  }
  if (provider === "openai" && isAnthropicModel(trimmed)) {
    throw new Error(`Anthropic model ${trimmed} cannot be used with OpenAI`)
  }
  if ((provider === "anthropic" || provider === "bedrock") && isOpenAiModel(trimmed)) {
    throw new Error(`${provider} model ${trimmed} cannot be used with Anthropic-compatible provider`)
  }
  if (provider === "anthropic") {
    return trimmed.replace(/^(?:us|eu|apac|global)\.anthropic\./, "")
  }
  if (provider === "bedrock"
    && /^claude-/i.test(trimmed)
    && !trimmed.includes(":")
  ) {
    return `us.anthropic.${trimmed}`
  }
  return trimmed
}

function settingFor(env: AssistantEnv, context: LlmContext): LlmProviderSetting {
  return context === "ask"
    ? env.LIMETRY_ASSISTANT_PROVIDER
    : env.LIMETRY_EVAL_GRADER_PROVIDER
}

function modelFor(env: AssistantEnv, context: LlmContext, provider: LlmProvider): string {
  const requested = context === "ask"
    ? provider === "bedrock"
      ? env.LIMETRY_BEDROCK_MODEL_ID || env.LIMETRY_ASSISTANT_MODEL
      : env.LIMETRY_ASSISTANT_MODEL
    : env.LIMETRY_EVAL_GRADER_MODEL
  if (requested) {
    return normalizeModelForProvider(requested, provider)
  }
  if (provider === "anthropic") {
    return DEFAULT_SONNET_ANTHROPIC_MODEL
  }
  if (provider === "openai") {
    return context === "grader" ? DEFAULT_OPENAI_GRADER_MODEL : DEFAULT_OPENAI_CHAT_MODEL
  }
  return DEFAULT_SONNET_BEDROCK_MODEL
}

function hasProviderCredentials(env: AssistantEnv, provider: LlmProvider): boolean {
  if (provider === "anthropic") {
    return Boolean(env.ANTHROPIC_API_KEY)
  }
  if (provider === "openai") {
    return Boolean(env.OPENAI_API_KEY)
  }
  return hasAwsCredentials(env)
}

export function resolveLlmTarget(
  env: AssistantEnv,
  context: LlmContext,
): ResolvedLlmTarget | null {
  const setting = settingFor(env, context)
  const providers: LlmProvider[] = setting === "auto"
    ? ["anthropic", "openai", "bedrock"]
    : [setting]
  for (const provider of providers) {
    if (!hasProviderCredentials(env, provider)) {
      continue
    }
    return { provider, model: modelFor(env, context, provider) }
  }
  return null
}
