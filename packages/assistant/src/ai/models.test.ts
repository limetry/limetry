import { describe, expect, it } from "vitest"

import { loadAssistantEnv } from "../env.js"
import {
  normalizeModelForProvider,
  resolveLlmTarget,
} from "./models.js"

describe("centralized LLM model registry", () => {
  it("uses Anthropic before OpenAI and Bedrock in auto mode", () => {
    const env = loadAssistantEnv({
      ANTHROPIC_API_KEY: "anthropic",
      OPENAI_API_KEY: "openai",
      AWS_PROFILE: "profile",
      LIMETRY_ASSISTANT_BACKEND: "memory",
    })
    expect(resolveLlmTarget(env, "ask")).toEqual({
      provider: "anthropic",
      model: "claude-sonnet-4-6",
    })
  })

  it("supports independent provider and model choices per context", () => {
    const env = loadAssistantEnv({
      ANTHROPIC_API_KEY: "anthropic",
      AWS_PROFILE: "profile",
      LIMETRY_ASSISTANT_PROVIDER: "bedrock",
      LIMETRY_BEDROCK_MODEL_ID: "us.anthropic.claude-sonnet-4-6",
      LIMETRY_EVAL_GRADER_PROVIDER: "anthropic",
      LIMETRY_EVAL_GRADER_MODEL: "us.anthropic.claude-sonnet-4-6",
      LIMETRY_ASSISTANT_BACKEND: "memory",
    })
    expect(resolveLlmTarget(env, "ask")).toEqual({
      provider: "bedrock",
      model: "us.anthropic.claude-sonnet-4-6",
    })
    expect(resolveLlmTarget(env, "grader")).toEqual({
      provider: "anthropic",
      model: "claude-sonnet-4-6",
    })
  })

  it("rejects models from another provider family", () => {
    expect(() => normalizeModelForProvider("gpt-4o", "bedrock")).toThrow(
      "cannot be used with Anthropic-compatible provider",
    )
    expect(() => normalizeModelForProvider("claude-sonnet-4-6", "openai")).toThrow(
      "cannot be used with OpenAI",
    )
  })

  it("returns no target when the selected provider has no credentials", () => {
    const env = loadAssistantEnv({
      LIMETRY_ASSISTANT_PROVIDER: "anthropic",
      LIMETRY_ASSISTANT_BACKEND: "memory",
    })
    expect(resolveLlmTarget(env, "ask")).toBeNull()
  })
})
