/**
 * Classification metrics for the three-way policy decision.
 */

import type { Label } from "./gate.js"

/** Decision labels in report order. */
export const LABELS: Label[] = ["allow", "deny", "require_approval"]

/** Precision / recall / F1 for one label. `null` when undefined (no support). */
export type LabelScore = {
  label: Label
  precision: number | null
  recall: number | null
  f1: number | null
  support: number
  predicted: number
}

/** Expected-vs-actual pair. */
export type Pair = { expected: Label, actual: Label }

/** Aggregate metrics for a set of pairs. */
export type Metrics = {
  total: number
  correct: number
  accuracy: number
  labels: LabelScore[]
  confusion: Record<Label, Record<Label, number>>
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator
}

/**
 * Computes per-label precision/recall and a confusion matrix.
 *
 * @param pairs - Expected and actual decisions.
 * @returns Metrics.
 */
export function computeMetrics(pairs: Pair[]): Metrics {
  const confusion = Object.fromEntries(
    LABELS.map((expected) => [expected, Object.fromEntries(LABELS.map((actual) => [actual, 0]))]),
  ) as Record<Label, Record<Label, number>>
  for (const pair of pairs) {
    confusion[pair.expected][pair.actual] += 1
  }
  const labels = LABELS.map((label) => {
    const tp = confusion[label][label]
    const support = LABELS.reduce((sum, actual) => sum + confusion[label][actual], 0)
    const predicted = LABELS.reduce((sum, expected) => sum + confusion[expected][label], 0)
    const precision = ratio(tp, predicted)
    const recall = ratio(tp, support)
    const f1 = precision === null || recall === null || precision + recall === 0
      ? null
      : (2 * precision * recall) / (precision + recall)
    return { label, precision, recall, f1, support, predicted }
  })
  const correct = pairs.filter((pair) => pair.expected === pair.actual).length
  return {
    total: pairs.length,
    correct,
    accuracy: pairs.length === 0 ? 0 : correct / pairs.length,
    labels,
    confusion,
  }
}
