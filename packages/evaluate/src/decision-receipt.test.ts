import { createHmac } from "node:crypto"

import { afterEach, describe, expect, it, vi } from "vitest"

import { createDecisionReceipt, verifyDecisionReceipt } from "./decision-receipt.js"

const secret = "test-secret"
const nowSeconds = Math.floor(new Date("2026-12-11T12:00:00.000Z").getTime() / 1000)

function freezeClock(): void {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"))
}

afterEach(() => {
  vi.useRealTimers()
})

describe("createDecisionReceipt", () => {
  it("signs the decision fields with the documented payload format", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "deny",
      decisionId: "decision-1",
      digest: "abc123",
      expSeconds: 600,
      reasons: ["cost 501 exceeds max_cost_minor 500", "policy is not active"],
    })
    expect(receipt).toMatchObject({
      decision: "deny",
      decision_id: "decision-1",
      digest: "abc123",
      exp: nowSeconds + 600,
      reasons: ["cost 501 exceeds max_cost_minor 500", "policy is not active"],
    })
    const expectedSig = createHmac("sha256", secret)
      .update(
        `decision-1.deny.abc123.${nowSeconds + 600}.`
        + "cost 501 exceeds max_cost_minor 500|policy is not active",
      )
      .digest("hex")
    expect(receipt.sig).toBe(expectedSig)
    expect(receipt.sig).toMatch(/^[0-9a-f]{64}$/)
  })

  it("defaults the expiry to five minutes", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "allow",
      digest: "abc123",
    })
    expect(receipt.exp).toBe(nowSeconds + 300)
  })

  it("generates a decision id when none is supplied", () => {
    const first = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    const second = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(first.decision_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(second.decision_id).not.toBe(first.decision_id)
  })

  it("defaults reasons to an empty list", () => {
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(receipt.reasons).toEqual([])
  })
})

describe("verifyDecisionReceipt", () => {
  it("verifies a freshly created receipt", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "approval_required",
      digest: "abc123",
      reasons: ["action_type refund requires human approval"],
    })
    expect(verifyDecisionReceipt(secret, receipt)).toBe(true)
  })

  it("rejects a receipt signed with a different secret", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(verifyDecisionReceipt("other-secret", receipt)).toBe(false)
  })

  it("rejects a tampered decision", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "deny", digest: "a" })
    expect(verifyDecisionReceipt(secret, { ...receipt, decision: "allow" })).toBe(false)
  })

  it("rejects a tampered digest", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(verifyDecisionReceipt(secret, { ...receipt, digest: "b" })).toBe(false)
  })

  it("rejects tampered reasons", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "deny",
      digest: "a",
      reasons: ["policy is not active"],
    })
    expect(verifyDecisionReceipt(secret, { ...receipt, reasons: [] })).toBe(false)
    expect(verifyDecisionReceipt(
      secret,
      { ...receipt, reasons: ["policy is not active", "extra"] },
    )).toBe(false)
  })

  it("rejects a tampered decision id", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "allow",
      decisionId: "decision-1",
      digest: "a",
    })
    expect(verifyDecisionReceipt(secret, { ...receipt, decision_id: "decision-2" }))
      .toBe(false)
  })

  it("rejects a tampered expiry", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(verifyDecisionReceipt(secret, { ...receipt, exp: receipt.exp + 3600 }))
      .toBe(false)
  })

  it("rejects a signature of the wrong length", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: receipt.sig.slice(1) }))
      .toBe(false)
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: "" })).toBe(false)
  })

  it("rejects a signature truncated to a matching prefix", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: receipt.sig.slice(0, 63) }))
      .toBe(false)
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: `${receipt.sig}0` }))
      .toBe(false)
  })

  it("rejects a signature differing only in the last character", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    const last = receipt.sig.at(-1)
    const flipped = `${receipt.sig.slice(0, -1)}${last === "0" ? "1" : "0"}`
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: flipped })).toBe(false)
  })

  it("rejects a signature differing only in the first character", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, { decision: "allow", digest: "a" })
    const first = receipt.sig.at(0)
    const flipped = `${first === "0" ? "1" : "0"}${receipt.sig.slice(1)}`
    expect(verifyDecisionReceipt(secret, { ...receipt, sig: flipped })).toBe(false)
  })

  it("rejects an expired receipt", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "allow",
      digest: "a",
      expSeconds: -1,
    })
    expect(verifyDecisionReceipt(secret, receipt)).toBe(false)
  })

  it("verifies a receipt expiring in the current second", () => {
    freezeClock()
    const receipt = createDecisionReceipt(secret, {
      decision: "allow",
      digest: "a",
      expSeconds: 0,
    })
    expect(receipt.exp).toBe(nowSeconds)
    expect(verifyDecisionReceipt(secret, receipt)).toBe(true)
  })
})
