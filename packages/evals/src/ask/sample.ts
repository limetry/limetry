/**
 * Stable stratified sampling for the human spot-check of the grader.
 */

import { createHash } from "node:crypto"

import type { AskGrade, AskResult } from "./dataset.js"

/** Fraction of graded answers a human re-grades. */
export const SPOT_CHECK_FRACTION = 0.2

/** One worksheet row. */
export type SpotCheckRow = {
  id: string
  kind: AskResult["kind"]
  question: string
  reference: string
  answer: string
  retrieved: AskResult["retrieved"]
  grader: AskGrade
  human: Omit<AskGrade, "rationale"> & { notes: string } | null
}

function rank(id: string): string {
  return createHash("sha256").update(`limetry-ask-spot-check:${id}`).digest("hex")
}

/**
 * Picks a stable, stratified sample of graded rows.
 *
 * @param rows - Graded rows.
 * @param fraction - Share to sample.
 * @returns Sampled rows.
 */
export function sampleForSpotCheck(rows: AskResult[], fraction = SPOT_CHECK_FRACTION): AskResult[] {
  const graded = rows.filter((row) => row.grade !== null)
  const picked: AskResult[] = []
  for (const kind of ["in_scope", "out_of_scope"] as const) {
    const pool = graded.filter((row) => row.kind === kind).sort((a, b) => rank(a.id).localeCompare(rank(b.id)))
    picked.push(...pool.slice(0, Math.max(1, Math.round(pool.length * fraction))))
  }
  return picked.sort((a, b) => a.id.localeCompare(b.id))
}
