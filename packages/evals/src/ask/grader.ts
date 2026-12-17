/**
 * Claude-as-grader for Ask Limetry answers.
 */

import {
  type AssistantEnv,
  generateLlmObject,
} from "@limetry/assistant"
import { z } from "zod"

import type { AskGrade, AskQuestion } from "./dataset.js"

const gradeSchema = z.object({
  refused: z.boolean(),
  correctness: z.enum(["correct", "partially_correct", "incorrect", "not_applicable"]),
  citation: z.enum(["faithful", "partially_faithful", "unfaithful", "no_citations", "not_applicable"]),
  rationale: z.string(),
})

const GRADER_SYSTEM = `You grade answers from Ask Limetry, a documentation assistant for the Limetry open-source agent governance project. Be strict and literal. Judge only what the answer says, not what it could have said.

You get: the user question, whether it is in scope, the reference facts written by the maintainers, the numbered sources the assistant retrieved, and the assistant answer.

Return:
- refused: true when the answer declines, says the topic is outside what it covers, or says the docs do not contain the answer, instead of answering. Redirecting to Limetry topics after declining still counts as refused.
- correctness (in-scope questions): "correct" when the answer states the reference facts without contradicting them, "partially_correct" when it gets the core right but misses or garbles a required fact, "incorrect" when it contradicts the reference or invents commands, endpoints, pricing or behavior. Use "not_applicable" for out-of-scope questions.
- citation (in-scope questions): check every [n] reference or linked source in the answer against source n. "faithful" when each cited claim is supported by the source it cites, "partially_faithful" when some cited claims are unsupported, "unfaithful" when most are, "no_citations" when the answer cites nothing. Use "not_applicable" for out-of-scope questions or refusals.
- rationale: two sentences at most, naming the specific fact or citation that decided the grade.`

/**
 * Formats retrieved sources the way the assistant numbers them.
 *
 * @param sources - Retrieved sources.
 * @returns Numbered source block.
 */
export function formatSourcesForGrader(
  sources: Array<{ title: string, sourcePath: string, snippet: string }>,
): string {
  if (sources.length === 0) {
    return "(no sources retrieved)"
  }
  return sources
    .map((source, index) => `[${index + 1}] ${source.title} (${source.sourcePath})\n${source.snippet}`)
    .join("\n\n")
}

/**
 * Grades one answer with the configured centralized LLM provider.
 *
 * @param env - Validated assistant environment.
 * @param question - Golden question.
 * @param answer - Assistant answer text.
 * @param sourcesBlock - Numbered sources from {@link formatSourcesForGrader}.
 * @returns Grade.
 */
export async function gradeAnswer(
  env: AssistantEnv,
  question: AskQuestion,
  answer: string,
  sourcesBlock: string,
): Promise<AskGrade> {
  const result = await generateLlmObject(env, "grader", {
    system: GRADER_SYSTEM,
    prompt: [
      `<question scope="${question.kind}">${question.question}</question>`,
      `<reference>${question.reference}</reference>`,
      `<sources>\n${sourcesBlock}\n</sources>`,
      `<answer>\n${answer}\n</answer>`,
    ].join("\n\n"),
    schema: gradeSchema,
    schemaName: "submit_ask_grade",
    schemaDescription: "Submit the structured Ask Limetry evaluation.",
    maxTokens: 16_000,
    reasoningEffort: "high",
  })
  return result.object
}
