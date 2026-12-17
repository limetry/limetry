import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const sdk = vi.hoisted(() => ({
  runtimeSend: vi.fn(),
  agentSend: vi.fn(),
  generateText: vi.fn(),
  streamText: vi.fn(),
  anthropicModel: vi.fn((id: string) => ({ provider: "anthropic", id })),
  openaiModel: vi.fn((id: string) => ({ provider: "openai", id })),
  poolQuery: vi.fn(),
  poolEnd: vi.fn(),
}))

vi.mock("@aws-sdk/client-bedrock-runtime", () => ({
  BedrockRuntimeClient: class {
    send = sdk.runtimeSend
  },
  ConverseCommand: class {
    constructor(readonly input: unknown) {}
  },
  ConverseStreamCommand: class {
    constructor(readonly input: unknown) {}
  },
  InvokeModelCommand: class {
    constructor(readonly input: unknown) {}
  },
}))

vi.mock("@aws-sdk/client-bedrock-agent-runtime", () => ({
  BedrockAgentRuntimeClient: class {
    send = sdk.agentSend
  },
  RetrieveCommand: class {
    constructor(readonly input: unknown) {}
  },
  RetrieveAndGenerateCommand: class {
    constructor(readonly input: unknown) {}
  },
}))

vi.mock("ai", () => ({ generateText: sdk.generateText, streamText: sdk.streamText }))
vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic: () => sdk.anthropicModel }))
vi.mock("@ai-sdk/openai", () => ({ createOpenAI: () => sdk.openaiModel }))
vi.mock("pg", () => ({
  Pool: class {
    query = sdk.poolQuery
    end = sdk.poolEnd
  },
}))

import { DEFAULT_SONNET_ANTHROPIC_MODEL, DEFAULT_SONNET_BEDROCK_MODEL } from "./ai/models.js"
import { canUseBedrockConverse, generateWithBedrockConverse, streamWithBedrockConverse } from "./bedrock-converse.js"
import { retrieveAndGenerateBedrock, retrieveBedrockKnowledgeBase } from "./bedrock-kb.js"
import {
  hasLlmProvider,
  prepareAssistantChatStream,
  resolveAssistantBackend,
  retrieveSources,
  runAssistantChat,
} from "./chat.js"
import { clearCorpusCache, loadCorpus, resolveCorpusPath, retrieveFromChunks } from "./corpus.js"
import { bedrockTitanEmbedding, cosineSimilarity, l2Normalize, localHashEmbedding, openAiEmbedding } from "./embeddings.js"
import { type AssistantEnv, hasAwsCredentials, loadAssistantEnv } from "./env.js"
import { retrievePgvector, upsertAssistantChunks } from "./pgvector-store.js"

const fixture = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "minimal-corpus.json")
const fakeHome = mkdtempSync(join(tmpdir(), "limetry-assistant-home-"))

function env(overrides: Partial<AssistantEnv> = {}): AssistantEnv {
  return {
    LIMETRY_ASSISTANT_BACKEND: "memory",
    LIMETRY_ASSISTANT_CORPUS_PATH: fixture,
    LIMETRY_ASSISTANT_PUBLIC: true,
    ASSISTANT_PORT: 3870,
    LIMETRY_ASSISTANT_PROVIDER: "auto",
    LIMETRY_EVAL_GRADER_PROVIDER: "auto",
    ...overrides,
  }
}

async function collect(stream: AsyncIterable<string> | null): Promise<string> {
  let text = ""
  for await (const chunk of stream ?? []) text += chunk
  return text
}

beforeEach(() => {
  // Keep the container's real AWS setup out of credential detection.
  vi.stubEnv("HOME", fakeHome)
  vi.stubEnv("AWS_CONTAINER_CREDENTIALS_RELATIVE_URI", "")
  vi.stubEnv("AWS_CONTAINER_CREDENTIALS_FULL_URI", "")
  vi.stubEnv("AWS_WEB_IDENTITY_TOKEN_FILE", "")
  vi.stubEnv("AWS_ROLE_ARN", "")
  vi.spyOn(console, "warn").mockImplementation(() => {})
  clearCorpusCache()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const mock of Object.values(sdk)) mock.mockReset()
  sdk.anthropicModel.mockImplementation((id: string) => ({ provider: "anthropic", id }))
  sdk.openaiModel.mockImplementation((id: string) => ({ provider: "openai", id }))
})

afterAll(() => {
  rmSync(fakeHome, { recursive: true, force: true })
})

describe("env helpers", () => {
  it("loads defaults and coerces values", () => {
    const loaded = loadAssistantEnv({ LIMETRY_ASSISTANT_PUBLIC: "false", ASSISTANT_PORT: "4000", OPENAI_API_KEY: "  " })
    expect(loaded.LIMETRY_ASSISTANT_BACKEND).toBe("memory")
    expect(loaded.LIMETRY_ASSISTANT_PUBLIC).toBe(false)
    expect(loaded.ASSISTANT_PORT).toBe(4000)
    expect(loaded.OPENAI_API_KEY).toBeUndefined()
  })

  it("rejects invalid env", () => {
    expect(() => loadAssistantEnv({ LIMETRY_ASSISTANT_BACKEND: "nope" })).toThrow(/Invalid assistant env/)
  })

  it("detects AWS credentials from env fields, process env, or ~/.aws files", () => {
    expect(hasAwsCredentials(env())).toBe(false)
    expect(hasAwsCredentials(env({ AWS_PROFILE: "dev" }))).toBe(true)
    vi.stubEnv("AWS_ROLE_ARN", "arn:aws:iam::1:role/x")
    expect(hasAwsCredentials(env())).toBe(true)
    vi.stubEnv("AWS_ROLE_ARN", "")
    mkdirSync(join(fakeHome, ".aws"), { recursive: true })
    writeFileSync(join(fakeHome, ".aws", "config"), "[default]\n")
    try {
      expect(hasAwsCredentials(env())).toBe(true)
    } finally {
      rmSync(join(fakeHome, ".aws"), { recursive: true, force: true })
    }
  })
})

describe("embeddings", () => {
  it("builds normalized local embeddings and compares them", () => {
    const a = localHashEmbedding("install the server")
    expect(a).toHaveLength(256)
    expect(cosineSimilarity(a, a)).toBeCloseTo(1)
    expect(cosineSimilarity(a, new Array(256).fill(0))).toBe(0)
    expect(l2Normalize([0, 0])).toEqual([0, 0])
    expect(l2Normalize([3, 4])).toEqual([0.6, 0.8])
  })

  it("calls OpenAI embeddings and validates the response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ embedding: [1, 2] }] })))
      .mockResolvedValueOnce(new Response("quota", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })))
    vi.stubGlobal("fetch", fetchMock)
    expect(await openAiEmbedding("hi", "sk")).toEqual([1, 2])
    expect(fetchMock.mock.calls[0]![1].headers.authorization).toBe("Bearer sk")
    await expect(openAiEmbedding("hi", "sk")).rejects.toThrow("OpenAI embeddings failed (429): quota")
    await expect(openAiEmbedding("hi", "sk")).rejects.toThrow("missing vector")
  })

  it("calls Bedrock Titan embeddings", async () => {
    sdk.runtimeSend
      .mockResolvedValueOnce({ body: Buffer.from(JSON.stringify({ embedding: [0.5] })) })
      .mockResolvedValueOnce({ body: Buffer.from(JSON.stringify({})) })
    expect(await bedrockTitanEmbedding("x".repeat(9000), "titan", "us-east-1")).toEqual([0.5])
    const input = sdk.runtimeSend.mock.calls[0]![0].input
    expect(JSON.parse(input.body.toString()).inputText).toHaveLength(8000)
    await expect(bedrockTitanEmbedding("x", "titan", "us-east-1")).rejects.toThrow("missing embedding")
  })
})

describe("corpus", () => {
  it("resolves ~/, absolute, cwd-relative and ancestor paths", () => {
    expect(resolveCorpusPath("~/c.json")).toMatch(/c\.json$/)
    expect(resolveCorpusPath(fixture)).toBe(fixture)
    expect(resolveCorpusPath("package.json")).toMatch(/package\.json$/)
    expect(resolveCorpusPath("yarn.lock")).toMatch(/yarn\.lock$/)
    expect(resolveCorpusPath("definitely/missing.json")).toMatch(/definitely\/missing\.json$/)
  })

  it("loads, caches and retrieves chunks", () => {
    const chunks = loadCorpus(fixture)
    expect(chunks.length).toBeGreaterThan(0)
    expect(chunks[0]!.embedding).toHaveLength(256)
    expect(loadCorpus(fixture)).toBe(chunks)
    expect(loadCorpus("/no/such/corpus.json")).toEqual([])

    const sources = retrieveFromChunks("how do I self-host the server", chunks, 2)
    expect(sources.length).toBeGreaterThan(0)
    expect(sources.length).toBeLessThanOrEqual(2)
    expect(retrieveFromChunks("anything", [])).toEqual([])
  })

  it("falls back to top chunks when nothing scores positively", () => {
    const zero = new Array(256).fill(0)
    const chunks = [1, 2, 3, 4].map((n) => ({
      id: `c${n}`, title: "t", sourcePath: "x.md", text: "zzz", embedding: zero, priority: -100,
    }))
    expect(retrieveFromChunks("query", chunks as never, 6)).toHaveLength(3)
  })
})

describe("backend selection", () => {
  it("resolves the backend and provider availability", () => {
    expect(resolveAssistantBackend(env({ LIMETRY_ASSISTANT_BACKEND: "pgvector" }))).toBe("pgvector")
    expect(resolveAssistantBackend(env({ LIMETRY_ASSISTANT_BACKEND: "weird" as never }))).toBe("memory")
    expect(hasLlmProvider(env())).toBe(false)
    expect(hasLlmProvider(env({ OPENAI_API_KEY: "sk" }))).toBe(true)
    expect(hasLlmProvider(env({ AWS_ACCESS_KEY_ID: "AKIA" }))).toBe(true)
    expect(canUseBedrockConverse(env())).toBe(false)
  })
})

describe("retrieveSources", () => {
  it("uses the memory corpus by default", async () => {
    expect((await retrieveSources(env(), "install")).length).toBeGreaterThan(0)
  })

  it("uses Bedrock knowledge base retrieval", async () => {
    sdk.agentSend.mockResolvedValue({
      retrievalResults: [
        { content: { text: "kb text" }, location: { s3Location: { uri: "s3://bucket/docs/INSTALL.md" } }, score: 0.9 },
        { content: {}, location: { webLocation: { url: "https://limetry.org/docs/x" } } },
        {},
      ],
    })
    const sources = await retrieveSources(env({ LIMETRY_ASSISTANT_BACKEND: "bedrock-kb", LIMETRY_BEDROCK_KB_ID: "kb1" }), "q")
    expect(sources.map((s) => s.title)).toEqual(["INSTALL.md", "x", "bedrock-kb"])
    expect(await retrieveBedrockKnowledgeBase(env(), "q")).toEqual([])
  })

  it("uses pgvector and falls back to memory when it fails", async () => {
    sdk.poolQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("vector_dims")) return { rows: [{ dim: 256 }] }
      if (sql.includes("ORDER BY embedding")) {
        return { rows: [{ id: "p1", title: "Install", source_path: "INSTALL.md", section: null, body: "body", score: "0.8" }] }
      }
      return { rows: [] }
    })
    const pg = env({ LIMETRY_ASSISTANT_BACKEND: "pgvector", DATABASE_URL: "postgres://x" })
    const sources = await retrieveSources(pg, "install")
    expect(sources[0]).toMatchObject({ id: "p1", score: 0.8 })
    expect(sdk.poolEnd).toHaveBeenCalled()

    sdk.poolQuery.mockRejectedValue(new Error("no pg"))
    expect((await retrieveSources(pg, "install")).length).toBeGreaterThan(0)
  })
})

describe("pgvector store", () => {
  it("upserts chunks with vector literals", async () => {
    sdk.poolQuery.mockResolvedValue({ rows: [] })
    await upsertAssistantChunks({ query: sdk.poolQuery } as never, [
      { id: "a", title: "A", sourcePath: "a.md", text: "alpha", embedding: [1, 2] },
      { id: "b", title: "B", sourcePath: "b.md", section: "S", text: "beta" },
    ] as never)
    const inserts = sdk.poolQuery.mock.calls.filter((call) => String(call[0]).includes("INSERT INTO"))
    expect(inserts).toHaveLength(2)
    expect(inserts[0]![1]).toEqual(["a", "A", "a.md", null, "alpha", "[1,2]"])
    expect(inserts[1]![1][3]).toBe("S")
  })

  it("embeds queries with OpenAI or Bedrock when configured and checks dimensions", async () => {
    sdk.poolQuery.mockImplementation(async (sql: string) => (
      sql.includes("vector_dims") ? { rows: [{ dim: 256 }] } : { rows: [] }
    ))
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: [{ embedding: new Array(1536).fill(0.1) }] }))))
    await expect(retrievePgvector(env({ OPENAI_API_KEY: "sk" }), "q")).rejects.toThrow(/dimension mismatch/)

    sdk.runtimeSend.mockResolvedValue({ body: Buffer.from(JSON.stringify({ embedding: new Array(256).fill(0.1) })) })
    expect(await retrievePgvector(env({ LIMETRY_BEDROCK_EMBED_MODEL_ID: "titan" }), "q")).toEqual([])
  })
})

describe("Bedrock Converse", () => {
  const aws = env({ AWS_ACCESS_KEY_ID: "AKIA", LIMETRY_BEDROCK_REGION: "eu-west-1" })

  it("returns null without credentials", async () => {
    expect(await generateWithBedrockConverse(env(), "q", [])).toBeNull()
    expect(await streamWithBedrockConverse(env(), "q", [])).toBeNull()
  })

  it("generates text and handles empty or failed responses", async () => {
    sdk.runtimeSend
      .mockResolvedValueOnce({ output: { message: { content: [{ text: "Hello " }, { image: {} }, { text: "there" }] } } })
      .mockResolvedValueOnce({ output: { message: { content: [] } } })
      .mockRejectedValueOnce(new Error("throttled"))
    const history = [{ role: "user" as const, content: "earlier" }]
    expect(await generateWithBedrockConverse(aws, "q", [], history)).toEqual({ text: "Hello there", model: DEFAULT_SONNET_BEDROCK_MODEL })
    expect(sdk.runtimeSend.mock.calls[0]![0].input.messages[0]).toEqual({ role: "user", content: [{ text: "earlier" }] })
    expect(await generateWithBedrockConverse(aws, "q", [])).toBeNull()
    expect(await generateWithBedrockConverse(aws, "q", [])).toBeNull()
  })

  it("streams text deltas", async () => {
    async function* events() {
      yield { contentBlockDelta: { delta: { text: "a" } } }
      yield { contentBlockDelta: { delta: { toolUse: {} } } }
      yield { messageStop: {} }
      yield { contentBlockDelta: { delta: { text: "b" } } }
    }
    sdk.runtimeSend
      .mockResolvedValueOnce({ stream: events() })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("nope"))
    const streamed = await streamWithBedrockConverse(env({ ...aws, LIMETRY_BEDROCK_MODEL_ID: "custom" }), "q", [])
    expect(streamed?.model).toBe("custom")
    expect(await collect(streamed!.textStream)).toBe("ab")
    expect(await streamWithBedrockConverse(aws, "q", [])).toBeNull()
    expect(await streamWithBedrockConverse(aws, "q", [])).toBeNull()
  })
})

describe("Bedrock RetrieveAndGenerate", () => {
  it("returns null without a KB id or model", async () => {
    expect(await retrieveAndGenerateBedrock(env(), "q")).toBeNull()
    expect(await retrieveAndGenerateBedrock(env({ LIMETRY_BEDROCK_KB_ID: "kb" }), "q")).toBeNull()
  })

  it("builds the request with guardrails and maps citations", async () => {
    sdk.agentSend.mockResolvedValue({
      output: { text: "answer" },
      citations: [
        { retrievedReferences: [{ content: { text: "ref" }, location: { s3Location: { uri: "s3://b/USAGE.md" } } }] },
        { retrievedReferences: [{ location: { webLocation: { url: "https://x/y" } } }, {}] },
        {},
      ],
    })
    const result = await retrieveAndGenerateBedrock(env({
      LIMETRY_BEDROCK_KB_ID: "kb",
      LIMETRY_BEDROCK_MODEL_ID: "anthropic.claude",
      LIMETRY_BEDROCK_GUARDRAIL_ID: "g1",
    }), "q")
    const config = sdk.agentSend.mock.calls[0]![0].input.retrieveAndGenerateConfiguration.knowledgeBaseConfiguration
    expect(config.modelArn).toBe("arn:aws:bedrock:us-west-2::foundation-model/anthropic.claude")
    expect(config.generationConfiguration.guardrailConfiguration).toEqual({ guardrailId: "g1", guardrailVersion: "DRAFT" })
    expect(result?.answer).toBe("answer")
    expect(result?.sources.map((s) => s.id)).toEqual(["cite-0-0", "cite-1-0", "cite-1-1"])

    sdk.agentSend.mockResolvedValue({})
    const bare = await retrieveAndGenerateBedrock(env({ LIMETRY_BEDROCK_KB_ID: "kb", LIMETRY_BEDROCK_MODEL_ARN: "arn:aws:bedrock:x" }), "q")
    expect(bare).toMatchObject({ answer: "", sources: [], model: "arn:aws:bedrock:x" })
  })
})

describe("runAssistantChat", () => {
  it("rejects empty messages", async () => {
    await expect(runAssistantChat(env(), { message: "  " })).rejects.toThrow("message is required")
    await expect(prepareAssistantChatStream(env(), { message: "" })).rejects.toThrow("message is required")
  })

  it("returns an extractive answer without any LLM provider", async () => {
    const result = await runAssistantChat(env(), { message: "How do I self-host?" })
    expect(result.backend).toBe("memory")
    expect(result.model).toBeUndefined()
    expect(result.answer.length).toBeGreaterThan(0)
  })

  it("uses Anthropic via the AI SDK when configured", async () => {
    sdk.generateText.mockResolvedValue({ text: "from claude" })
    const result = await runAssistantChat(env({ ANTHROPIC_API_KEY: "sk-ant" }), {
      message: "install?",
      history: [{ role: "assistant", content: "hi" }],
    })
    expect(result).toMatchObject({ answer: "from claude", model: DEFAULT_SONNET_ANTHROPIC_MODEL })
    expect(sdk.generateText.mock.calls[0]![0].messages[0]).toEqual({ role: "assistant", content: "hi" })
  })

  it("uses OpenAI, falls back to an extractive answer when it fails, and honors an explicit Bedrock provider", async () => {
    sdk.generateText.mockResolvedValueOnce({ text: "from gpt" })
    expect((await runAssistantChat(env({ OPENAI_API_KEY: "sk", LIMETRY_ASSISTANT_MODEL: "gpt-x" }), { message: "q" })).model).toBe("gpt-x")

    // Auto picks the first provider with credentials (OpenAI here); a failure
    // falls back to the extractive answer, not to another provider.
    sdk.generateText.mockRejectedValueOnce(new Error("rate limited"))
    const fallback = await runAssistantChat(env({ OPENAI_API_KEY: "sk", AWS_ACCESS_KEY_ID: "AKIA" }), { message: "q" })
    expect(fallback.model).toBeUndefined()
    expect(fallback.answer.length).toBeGreaterThan(0)
    expect(sdk.runtimeSend).not.toHaveBeenCalled()

    sdk.runtimeSend.mockResolvedValueOnce({ output: { message: { content: [{ text: "from bedrock" }] } } })
    const bedrock = await runAssistantChat(env({
      OPENAI_API_KEY: "sk",
      AWS_ACCESS_KEY_ID: "AKIA",
      LIMETRY_ASSISTANT_PROVIDER: "bedrock",
    }), { message: "q" })
    expect(bedrock).toMatchObject({ answer: "from bedrock", model: DEFAULT_SONNET_BEDROCK_MODEL })
  })

  it("prefers Bedrock RetrieveAndGenerate for the bedrock-kb backend, with fallback on errors", async () => {
    const kbEnv = env({
      LIMETRY_ASSISTANT_BACKEND: "bedrock-kb",
      LIMETRY_BEDROCK_KB_ID: "kb",
      LIMETRY_BEDROCK_MODEL_ID: "m",
      AWS_ACCESS_KEY_ID: "AKIA",
    })
    sdk.agentSend.mockResolvedValueOnce({ output: { text: "kb answer" }, citations: [] })
    expect((await runAssistantChat(kbEnv, { message: "q" })).answer).toBe("kb answer")

    sdk.agentSend
      .mockRejectedValueOnce(new Error("kb down"))
      .mockResolvedValueOnce({ retrievalResults: [] })
    sdk.runtimeSend.mockResolvedValueOnce({ output: { message: { content: [{ text: "converse" }] } } })
    expect((await runAssistantChat(kbEnv, { message: "q" })).answer).toBe("converse")
  })
})

describe("prepareAssistantChatStream", () => {
  it("streams from the AI SDK when available", async () => {
    async function* text() {
      yield "x"
      yield "y"
    }
    sdk.streamText.mockReturnValue({ textStream: text(), usage: Promise.resolve({ inputTokens: 1, outputTokens: 2 }) })
    const prepared = await prepareAssistantChatStream(env({ ANTHROPIC_API_KEY: "k" }), { message: "install" })
    expect(prepared.model).toBe(DEFAULT_SONNET_ANTHROPIC_MODEL)
    expect(await collect(prepared.textStream)).toBe("xy")
    expect(prepared.fallbackAnswer.length).toBeGreaterThan(0)
  })

  it("streams from Bedrock when selected, and returns no stream when the provider fails or none is set", async () => {
    sdk.streamText.mockImplementation(() => {
      throw new Error("bad model")
    })
    const failed = await prepareAssistantChatStream(env({ OPENAI_API_KEY: "k", AWS_PROFILE: "p" }), { message: "q" })
    expect(failed.textStream).toBeNull()
    expect(failed.fallbackAnswer.length).toBeGreaterThan(0)

    async function* events() {
      yield { contentBlockDelta: { delta: { text: "bedrock" } } }
    }
    sdk.runtimeSend.mockResolvedValueOnce({ stream: events() })
    const viaBedrock = await prepareAssistantChatStream(
      env({ OPENAI_API_KEY: "k", AWS_PROFILE: "p", LIMETRY_ASSISTANT_PROVIDER: "bedrock" }),
      { message: "q" },
    )
    expect(await collect(viaBedrock.textStream)).toBe("bedrock")

    const none = await prepareAssistantChatStream(env(), { message: "q" })
    expect(none.textStream).toBeNull()
    expect(none.model).toBeUndefined()
  })
})
