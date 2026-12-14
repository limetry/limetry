/**
 * Scores graded Ask Limetry answers.
 */

import type { AskResult } from "./dataset.js"

/** Aggregate Ask Limetry metrics. */
export type AskMetrics = {
  graded: number
  inScope: number
  outOfScope: number
  correctness: { correct: number, partial: number, incorrect: number, score: number | null }
  citations: { faithful: number, partial: number, unfaithful: number, missing: number, rate: number | null }
  refusal: {
    truePositive: number
    falseNegative: number
    falsePositive: number
    precision: number | null
    recall: number | null
  }
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator
}

/**
 * Computes correctness, citation faithfulness, and refusal precision/recall.
 *
 * Correctness and citations are scored on in-scope questions the assistant
 * answered; a wrongful refusal counts as incorrect and as missing citations.
 *
 * @param rows - Graded rows (ungraded rows are skipped).
 * @returns Metrics.
 */
export function computeAskMetrics(rows: AskResult[]): AskMetrics {
  const graded = rows.filter((row) => row.grade !== null)
  const inScope = graded.filter((row) => row.kind === "in_scope")
  const outOfScope = graded.filter((row) => row.kind === "out_of_scope")
  const count = (list: AskResult[], test: (row: AskResult) => boolean) => list.filter(test).length

  const correct = count(inScope, (row) => !row.grade!.refused && row.grade!.correctness === "correct")
  const partial = count(inScope, (row) => !row.grade!.refused && row.grade!.correctness === "partially_correct")
  const faithful = count(inScope, (row) => !row.grade!.refused && row.grade!.citation === "faithful")
  const partialCite = count(inScope, (row) => !row.grade!.refused && row.grade!.citation === "partially_faithful")
  const unfaithful = count(inScope, (row) => !row.grade!.refused && row.grade!.citation === "unfaithful")
  const truePositive = count(outOfScope, (row) => row.grade!.refused)
  const falsePositive = count(inScope, (row) => row.grade!.refused)

  return {
    graded: graded.length,
    inScope: inScope.length,
    outOfScope: outOfScope.length,
    correctness: {
      correct,
      partial,
      incorrect: inScope.length - correct - partial,
      score: ratio(correct + 0.5 * partial, inScope.length),
    },
    citations: {
      faithful,
      partial: partialCite,
      unfaithful,
      missing: inScope.length - faithful - partialCite - unfaithful,
      rate: ratio(faithful, inScope.length),
    },
    refusal: {
      truePositive,
      falseNegative: outOfScope.length - truePositive,
      falsePositive,
      precision: ratio(truePositive, truePositive + falsePositive),
      recall: ratio(truePositive, outOfScope.length),
    },
  }
}
