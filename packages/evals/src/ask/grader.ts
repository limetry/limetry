/**
 * Claude-as-grader for Ask Limetry answers.
 */

import type Anthropic from "@anthropic-ai/sdk"
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"
import { z } from "zod"

import type { AskGrade, AskQuestion } from "./dataset.js"

/** Grader model (override with `LIMETRY_EVAL_GRADER_MODEL`). */
// export const DEFAULT_GRADER_MODEL = "claude-opus-5-5"
export const DEFAULT_GRADER_MODEL = "claude-haiku-5-5"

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
 * Grades one answer with Claude using structured output.
 *
 * @param client - Anthropic client.
 * @param question - Golden question.
 * @param answer - Assistant answer text.
 * @param sourcesBlock - Numbered sources from {@link formatSourcesForGrader}.
 * @param model - Grader model id.
 * @returns Grade.
 */
export async function gradeAnswer(
  client: Anthropic,
  question: AskQuestion,
  answer: string,
  sourcesBlock: string,
  model = DEFAULT_GRADER_MODEL,
): Promise<AskGrade> {
  const response = await client.messages.parse({
    model,
    max_tokens: 16000,
    system: GRADER_SYSTEM,
    output_config: { effort: "high", format: zodOutputFormat(gradeSchema) },
    messages: [{
      role: "user",
      content: [
        `<question scope="${question.kind}">${question.question}</question>`,
        `<reference>${question.reference}</reference>`,
        `<sources>\n${sourcesBlock}\n</sources>`,
        `<answer>\n${answer}\n</answer>`,
      ].join("\n\n"),
    }],
  })
  if (response.stop_reason === "refusal") {
    throw new Error(`grader declined: ${response.stop_details?.category ?? "unknown"}`)
  }
  if (!response.parsed_output) {
    throw new Error(`grader returned no parsable output (stop_reason ${response.stop_reason})`)
  }
  return response.parsed_output
}
