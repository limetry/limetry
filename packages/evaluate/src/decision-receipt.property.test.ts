import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { createDecisionReceipt, verifyDecisionReceipt } from "./decision-receipt.js"

const decision = fc.constantFrom("allow" as const, "deny" as const, "approval_required" as const)
const secret = fc.string({ minLength: 1 })
const digest = fc.stringMatching(/^[0-9a-f]{64}$/)
const reasons = fc.array(fc.string(), { maxLength: 5 })

const receiptInput = fc.record({
  decision,
  decisionId: fc.uuid(),
  digest,
  expSeconds: fc.integer({ min: 1, max: 86_400 }),
  reasons,
})

describe("decision receipts (property-based)", () => {
  it("verifies every receipt it creates with the same secret", () => {
    fc.assert(
      fc.property(secret, receiptInput, (key, input) => {
        expect(verifyDecisionReceipt(key, createDecisionReceipt(key, input))).toBe(true)
      }),
    )
  })

  it("rejects a receipt checked with a different secret", () => {
    fc.assert(
      fc.property(secret, secret, receiptInput, (key, otherKey, input) => {
        fc.pre(key !== otherKey)
        expect(verifyDecisionReceipt(otherKey, createDecisionReceipt(key, input))).toBe(false)
      }),
    )
  })

  it("rejects a receipt whose decision was changed", () => {
    fc.assert(
      fc.property(secret, receiptInput, decision, (key, input, otherDecision) => {
        fc.pre(otherDecision !== input.decision)
        const receipt = createDecisionReceipt(key, input)
        expect(verifyDecisionReceipt(key, { ...receipt, decision: otherDecision })).toBe(false)
      }),
    )
  })

  it("rejects a receipt whose digest was changed", () => {
    fc.assert(
      fc.property(secret, receiptInput, digest, (key, input, otherDigest) => {
        fc.pre(otherDigest !== input.digest)
        const receipt = createDecisionReceipt(key, input)
        expect(verifyDecisionReceipt(key, { ...receipt, digest: otherDigest })).toBe(false)
      }),
    )
  })

  it("rejects a receipt whose expiry was extended", () => {
    fc.assert(
      fc.property(secret, receiptInput, fc.integer({ min: 1, max: 1_000_000 }), (key, input, extra) => {
        const receipt = createDecisionReceipt(key, input)
        expect(verifyDecisionReceipt(key, { ...receipt, exp: receipt.exp + extra })).toBe(false)
      }),
    )
  })

  it("rejects a receipt whose signature was altered", () => {
    fc.assert(
      fc.property(secret, receiptInput, fc.nat(63), (key, input, position) => {
        const receipt = createDecisionReceipt(key, input)
        const flipped = receipt.sig[position] === "0" ? "1" : "0"
        const sig = receipt.sig.slice(0, position) + flipped + receipt.sig.slice(position + 1)
        expect(verifyDecisionReceipt(key, { ...receipt, sig })).toBe(false)
      }),
    )
  })
})
