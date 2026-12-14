/**
 * Ask Limetry golden questions and shared result types.
 */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { PACKAGE_ROOT } from "../policy/golden.js"

/** One golden question. */
export type AskQuestion = {
  id: string
  kind: "in_scope" | "out_of_scope"
  question: string
  reference: string
  sources: string[]
}

/** Grader verdict for one answer. */
export type AskGrade = {
  refused: boolean
  correctness: "correct" | "partially_correct" | "incorrect" | "not_applicable"
  citation: "faithful" | "partially_faithful" | "unfaithful" | "no_citations" | "not_applicable"
  rationale: string
}

/** One graded row. */
export type AskResult = AskQuestion & {
  answer: string
  model?: string
  retrieved: Array<{ title: string, sourcePath: string }>
  grade: AskGrade | null
  error?: string
}

/** Dataset path. */
export const ASK_DATASET_PATH = resolve(PACKAGE_ROOT, "datasets/ask-limetry.json")

/** Latest graded results path. */
export const ASK_RESULTS_PATH = resolve(PACKAGE_ROOT, "results/ask-results.json")

/** Human spot-check worksheet path. */
export const ASK_SPOT_CHECK_PATH = resolve(PACKAGE_ROOT, "results/ask-spot-check.json")

/**
 * Loads the Ask Limetry golden questions.
 *
 * @param path - Dataset path.
 * @returns Questions.
 */
export function loadAskQuestions(path = ASK_DATASET_PATH): AskQuestion[] {
  return (JSON.parse(readFileSync(path, "utf8")) as { questions: AskQuestion[] }).questions
}
