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

import Anthropic from "@anthropic-ai/sdk"
import { loadAssistantEnv, runAssistantChat } from "@limetry/assistant"

import { PACKAGE_ROOT } from "../policy/golden.js"
import { ASK_RESULTS_PATH, type AskResult, loadAskQuestions } from "./dataset.js"
import { DEFAULT_GRADER_MODEL, formatSourcesForGrader, gradeAnswer } from "./grader.js"
import { computeAskMetrics } from "./metrics.js"
import { renderAskMarkdown } from "./report.js"

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) {
  console.error("eval:ask needs ANTHROPIC_API_KEY for the assistant and the Claude grader.")
  process.exit(2)
}
const corpusPath = resolve(PACKAGE_ROOT, "../../docs/assistant/corpus/assistant-corpus.json")
if (!existsSync(corpusPath)) {
  console.error("Corpus missing. Run: yarn workspace @limetry/assistant assistant:ingest")
  process.exit(2)
}

const env = loadAssistantEnv({
  LIMETRY_ASSISTANT_BACKEND: "memory",
  LIMETRY_ASSISTANT_CORPUS_PATH: corpusPath,
  ANTHROPIC_API_KEY: apiKey,
  LIMETRY_ASSISTANT_MODEL: process.env.LIMETRY_ASSISTANT_MODEL,
})
const graderModel = process.env.LIMETRY_EVAL_GRADER_MODEL || DEFAULT_GRADER_MODEL
const client = new Anthropic({ apiKey })
const limitIndex = process.argv.indexOf("--limit")
const limit = limitIndex > 0 ? Number(process.argv[limitIndex + 1]) : Infinity
const questions = loadAskQuestions().slice(0, limit)

async function evaluate(question: (typeof questions)[number]): Promise<AskResult> {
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
    row.grade = await gradeAnswer(client, question, chat.answer, formatSourcesForGrader(chat.sources), graderModel)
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
}

const results: AskResult[] = new Array(questions.length)
let next = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < questions.length) {
    const index = next
    next += 1
    results[index] = await evaluate(questions[index])
    console.log(`${results[index].id} ${results[index].error ? `ERROR ${results[index].error}` : "graded"}`)
  }
}))

const metrics = computeAskMetrics(results)
const ranAt = new Date().toISOString()
mkdirSync(resolve(PACKAGE_ROOT, "results"), { recursive: true })
writeFileSync(
  ASK_RESULTS_PATH,
  `${JSON.stringify({ ranAt, graderModel, metrics, results }, null, 2)}\n`,
)
const markdown = renderAskMarkdown(metrics, results, {
  assistantModel: results.find((row) => row.model)?.model,
  graderModel,
  ranAt,
})
writeFileSync(resolve(PACKAGE_ROOT, "results/ask-report.md"), markdown)
console.log(markdown)

const ungraded = results.filter((row) => row.grade === null)
if (ungraded.length > 0) {
  console.error(`${ungraded.length} of ${results.length} questions were not graded: ${ungraded.map((row) => row.id).join(", ")}`)
  process.exit(1)
}
