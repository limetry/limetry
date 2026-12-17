/**
 * CLI: answers the Ask Limetry golden set with the real assistant pipeline and
 * grades every answer with Claude.
 *
 * Needs ANTHROPIC_API_KEY (used for both the assistant and the grader) and the
 * ingested corpus (`yarn workspace \@limetry/assistant assistant:ingest`).
 *
 * Usage: yarn workspace \@limetry/evals eval:ask [--limit N]
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

import {
  loadAssistantEnv,
  resolveLlmTarget,
  runAssistantChat,
  shutdownAiTelemetry,
  traceSpan,
} from "@limetry/assistant"
import { loadMonorepoDotenv } from "@limetry/preflight"

import { PACKAGE_ROOT } from "../policy/golden.js"
import { ASK_RESULTS_PATH, type AskResult, loadAskQuestions } from "./dataset.js"
import { formatSourcesForGrader, gradeAnswer } from "./grader.js"
import { computeAskMetrics } from "./metrics.js"
import { renderAskMarkdown } from "./report.js"

loadMonorepoDotenv({ path: resolve(PACKAGE_ROOT, "../..") })
const corpusPath = resolve(PACKAGE_ROOT, "../../docs/assistant/corpus/assistant-corpus.json")
if (!existsSync(corpusPath)) {
  console.error("Corpus missing. Run: yarn workspace @limetry/assistant assistant:ingest")
  process.exit(2)
}

const env = loadAssistantEnv({
  ...process.env,
  LIMETRY_ASSISTANT_BACKEND: "memory",
  LIMETRY_ASSISTANT_CORPUS_PATH: corpusPath,
})
const assistantTarget = resolveLlmTarget(env, "ask")
const graderTarget = resolveLlmTarget(env, "grader")
if (!assistantTarget || !graderTarget) {
  console.error(
    "eval:ask needs configured credentials for both ask and grader contexts. "
    + "Set provider-specific credentials or pin LIMETRY_*_PROVIDER.",
  )
  process.exit(2)
}
const activeAssistantTarget = assistantTarget!
const graderModel = graderTarget.model
const runId = new Date().toISOString()
const limitIndex = process.argv.indexOf("--limit")
const limit = limitIndex > 0 ? Number(process.argv[limitIndex + 1]) : Infinity
const questions = loadAskQuestions().slice(0, limit)

async function evaluate(question: (typeof questions)[number]): Promise<AskResult> {
  return traceSpan(env, "eval.ask.question", {
    context: "ask",
    model: activeAssistantTarget.model,
    metadata: {
      runId,
      questionId: question.id,
      kind: question.kind,
    },
  }, async () => {
    try {
      const chat = await runAssistantChat(env, { message: question.question })
      const row: AskResult = {
        ...question,
        answer: chat.answer,
        model: chat.model,
        retrieved: chat.sources.map((source) => ({ title: source.title, sourcePath: source.sourcePath })),
        grade: null,
      }
      if (!chat.model) {
        return { ...row, error: "assistant fell back to the canned answer (no LLM synthesis)" }
      }
      row.grade = await gradeAnswer(env, question, chat.answer, formatSourcesForGrader(chat.sources))
      return row
    } catch (error) {
      return {
        ...question,
        answer: "",
        retrieved: [],
        grade: null,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  })
}

const results: AskResult[] = new Array(questions.length)
try {
  let next = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < questions.length) {
      const index = next
      next += 1
      results[index] = await evaluate(questions[index])
      console.log(`${results[index].id} ${results[index].error ? `ERROR ${results[index].error}` : "graded"}`)
    }
  }))
} finally {
  await shutdownAiTelemetry()
}

const metrics = computeAskMetrics(results)
const ranAt = new Date().toISOString()
mkdirSync(resolve(PACKAGE_ROOT, "results"), { recursive: true })
writeFileSync(
  ASK_RESULTS_PATH,
  `${JSON.stringify({
    ranAt,
    assistantProvider: activeAssistantTarget.provider,
    assistantModel: activeAssistantTarget.model,
    graderProvider: graderTarget.provider,
    graderModel,
    metrics,
    results,
  }, null, 2)}\n`,
)
const markdown = renderAskMarkdown(metrics, results, {
  assistantModel: results.find((row) => row.model)?.model,
  assistantProvider: activeAssistantTarget.provider,
  graderModel,
  graderProvider: graderTarget.provider,
  ranAt,
})
writeFileSync(resolve(PACKAGE_ROOT, "results/ask-report.md"), markdown)
console.log(markdown)

const ungraded = results.filter((row) => row.grade === null)
if (ungraded.length > 0) {
  console.error(`${ungraded.length} of ${results.length} questions were not graded: ${ungraded.map((row) => row.id).join(", ")}`)
  process.exit(1)
}
