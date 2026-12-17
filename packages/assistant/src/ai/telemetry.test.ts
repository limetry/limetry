import { describe, expect, it } from "vitest"

import { loadAssistantEnv } from "../env.js"
import {
  flushAiTelemetry,
  shutdownAiTelemetry,
  startGenerationObservation,
  traceSpan,
} from "./telemetry.js"

describe("AI telemetry", () => {
  it("is a no-op when Langfuse credentials are absent", async () => {
    const env = loadAssistantEnv({ LIMETRY_ASSISTANT_BACKEND: "memory" })
    const observation = startGenerationObservation(env, {
      context: "ask",
      provider: "bedrock",
      model: "us.anthropic.claude-sonnet-4-6",
    })
    expect(() => observation.finish("answer", {
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
    })).not.toThrow()
    await expect(traceSpan(env, "test.span", { context: "ask" }, async () => "ok"))
      .resolves.toBe("ok")
    await expect(flushAiTelemetry(1)).resolves.toBeUndefined()
    await expect(shutdownAiTelemetry(1)).resolves.toBeUndefined()
  })
})
