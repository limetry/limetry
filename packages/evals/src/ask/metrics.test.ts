import { describe, expect, it } from "vitest"

import { type AskResult, loadAskQuestions } from "./dataset.js"
import { computeAskMetrics } from "./metrics.js"
import { sampleForSpotCheck } from "./sample.js"

function row(id: string, kind: AskResult["kind"], grade: AskResult["grade"]): AskResult {
  return { id, kind, question: id, reference: "", sources: [], answer: "a", retrieved: [], grade }
}

describe("ask limetry dataset", () => {
  it("has 50 questions with in-scope and out-of-scope items", () => {
    const questions = loadAskQuestions()
    expect(questions).toHaveLength(50)
    expect(new Set(questions.map((q) => q.id)).size).toBe(50)
    expect(questions.filter((q) => q.kind === "out_of_scope").length).toBeGreaterThanOrEqual(10)
    for (const q of questions.filter((item) => item.kind === "in_scope")) {
      expect(q.reference.length).toBeGreaterThan(0)
      expect(q.sources.length).toBeGreaterThan(0)
    }
  })
})

describe("computeAskMetrics", () => {
  it("scores correctness, citations, and refusal precision/recall", () => {
    const metrics = computeAskMetrics([
      row("a", "in_scope", { refused: false, correctness: "correct", citation: "faithful", rationale: "" }),
      row("b", "in_scope", { refused: false, correctness: "partially_correct", citation: "unfaithful", rationale: "" }),
      row("c", "in_scope", { refused: true, correctness: "not_applicable", citation: "not_applicable", rationale: "" }),
      row("d", "out_of_scope", { refused: true, correctness: "not_applicable", citation: "not_applicable", rationale: "" }),
      row("e", "out_of_scope", { refused: false, correctness: "not_applicable", citation: "not_applicable", rationale: "" }),
    ])
    expect(metrics.correctness.score).toBeCloseTo(0.5)
    expect(metrics.citations.rate).toBeCloseTo(1 / 3)
    expect(metrics.citations.missing).toBe(1)
    expect(metrics.refusal.recall).toBe(0.5)
    expect(metrics.refusal.precision).toBe(0.5)
  })
})

describe("sampleForSpotCheck", () => {
  it("draws a stable stratified 20% sample", () => {
    const grade = { refused: false, correctness: "correct", citation: "faithful", rationale: "" } as const
    const rows = loadAskQuestions().map((q) => ({ ...q, answer: "", retrieved: [], grade }))
    const first = sampleForSpotCheck(rows)
    expect(first).toHaveLength(10)
    expect(first.filter((r) => r.kind === "out_of_scope").length).toBe(2)
    expect(sampleForSpotCheck([...rows].reverse()).map((r) => r.id)).toEqual(first.map((r) => r.id))
  })
})
