/**
 * Ask Limetry product assistant orchestration (memory / pgvector / Bedrock).
 *
 * Anthropic/OpenAI use the AI SDK when API keys are set. Bedrock uses AWS SDK
 * Converse / ConverseStream only (never `@ai-sdk/amazon-bedrock`).
 */

import { generateLlmText, streamLlmText } from "./ai/client.js"
import { resolveLlmTarget } from "./ai/models.js"
import { enrichSources } from "./citations.js"
import { loadCorpus, retrieveFromChunks } from "./corpus.js"
import { type AssistantEnv,hasAwsCredentials } from "./env.js"
import { ASSISTANT_SYSTEM_PROMPT, extractiveAnswer } from "./prompt.js"
import type {
  AssistantBackendName,
  AssistantChatRequest,
  AssistantChatResponse,
  AssistantSource,
} from "./types.js"

/**
 * Resolves the active assistant retrieval backend from env.
 *
 * @param env - Assistant env.
 * @returns Backend name.
 */
export function resolveAssistantBackend(env: AssistantEnv): AssistantBackendName {
  const value = env.LIMETRY_ASSISTANT_BACKEND
  if (value === "pgvector" || value === "bedrock-kb" || value === "memory") {
    return value
  }
  return "memory"
}

/**
 * Returns whether an LLM provider is configured for synthesis.
 *
 * @param env - Assistant env.
 * @returns True when Anthropic, OpenAI, or usable Bedrock credentials exist.
 */
export function hasLlmProvider(env: AssistantEnv): boolean {
  return resolveLlmTarget(env, "ask") !== null
}

/**
 * Retrieves sources for a question using the configured backend.
 *
 * @param env - Assistant env.
 * @param message - User question.
 * @returns Ranked sources.
 */
export async function retrieveSources(
  env: AssistantEnv,
  message: string,
): Promise<AssistantSource[]> {
  const backend = resolveAssistantBackend(env)
  if (backend === "bedrock-kb") {
    const { retrieveBedrockKnowledgeBase } = await import("./bedrock-kb.js")
    return enrichSources(await retrieveBedrockKnowledgeBase(env, message))
  }
  if (backend === "pgvector") {
    const { retrievePgvector } = await import("./pgvector-store.js")
    try {
      return enrichSources(await retrievePgvector(env, message))
    } catch {
      // Fall through to memory corpus when Postgres/pgvector is unavailable.
    }
  }
  const chunks = loadCorpus(env.LIMETRY_ASSISTANT_CORPUS_PATH)
  return retrieveFromChunks(message, chunks)
}

/**
 * Runs retrieve + generate for an Ask Limetry chat turn.
 *
 * @param env - Assistant env.
 * @param request - Chat payload.
 * @returns Answer with citations.
 */
export async function runAssistantChat(
  env: AssistantEnv,
  request: AssistantChatRequest,
): Promise<AssistantChatResponse> {
  const message = request.message.trim()
  if (!message) {
    throw new Error("message is required")
  }

  const backend = resolveAssistantBackend(env)

  if (backend === "bedrock-kb" && env.LIMETRY_BEDROCK_KB_ID && hasAwsCredentials(env)) {
    try {
      const { retrieveAndGenerateBedrock } = await import("./bedrock-kb.js")
      const generated = await retrieveAndGenerateBedrock(env, message)
      if (generated) {
        return {
          ...generated,
          sources: enrichSources(generated.sources),
        }
      }
    } catch (error) {
      console.warn("[assistant] Bedrock RetrieveAndGenerate failed; falling back", error)
    }
  }

  const sources = await retrieveSources(env, message)
  const generated = await generateLlmText(env, "ask", {
    system: ASSISTANT_SYSTEM_PROMPT,
    message,
    sources,
    history: request.history,
  }).catch((error) => {
    console.warn("[assistant] LLM generation failed; falling back", error)
    return null
  })
  if (generated) {
    return {
      answer: generated.text,
      sources,
      backend,
      model: generated.model,
    }
  }

  if (!hasLlmProvider(env)) {
    console.warn(
      "[assistant] No LLM provider configured (ANTHROPIC_API_KEY, OPENAI_API_KEY, or Bedrock with AWS credentials). Returning conversational fallback.",
    )
  }

  return {
    answer: extractiveAnswer(message, sources),
    sources,
    backend,
  }
}

/**
 * Prepares a streaming chat turn (retrieve first, then stream tokens).
 *
 * @param env - Assistant env.
 * @param request - Chat payload.
 * @returns Sources, backend, and optional text stream.
 */
export async function prepareAssistantChatStream(
  env: AssistantEnv,
  request: AssistantChatRequest,
): Promise<{
  sources: AssistantSource[]
  backend: AssistantBackendName
  model?: string
  textStream: AsyncIterable<string> | null
  fallbackAnswer: string
}> {
  const message = request.message.trim()
  if (!message) {
    throw new Error("message is required")
  }
  const backend = resolveAssistantBackend(env)
  const sources = await retrieveSources(env, message)

  const generated = await streamLlmText(env, "ask", {
    system: ASSISTANT_SYSTEM_PROMPT,
    message,
    sources,
    history: request.history,
  }).catch((error) => {
    console.warn("[assistant] LLM streaming failed; falling back", error)
    return null
  })
  if (generated) {
    return {
      sources,
      backend,
      model: generated.model,
      textStream: generated.textStream,
      fallbackAnswer: extractiveAnswer(message, sources),
    }
  }

  return {
    sources,
    backend,
    textStream: null,
    fallbackAnswer: extractiveAnswer(message, sources),
  }
}
