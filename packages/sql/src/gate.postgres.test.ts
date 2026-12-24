import { beforeEach, describe, expect, it, vi } from "vitest"

const query = vi.fn()

vi.mock("pg", () => ({
  default: {
    Client: class {
      connect = vi.fn(async () => undefined)
      end = vi.fn(async () => undefined)
      query = query
    },
  },
}))

const { SqlActionGate } = await import("./gate.js")

function gate() {
  return new SqlActionGate({
    connectionString: "postgres://local/db",
    apiKey: "token",
    baseUrl: "http://localhost:3810",
    policyId: "11111111-1111-4111-8111-111111111111",
    dryRun: false,
    fetch: vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, approved: true, decision: "allow", reasons: [], decision_id: "d" }),
    })) as unknown as typeof fetch,
  })
}

describe("SqlActionGate Postgres execution", () => {
  beforeEach(() => {
    query.mockReset()
    query.mockResolvedValue({ rowCount: 0, rows: [], fields: [] })
  })

  it("runs reads in a read-only transaction with the extended protocol", async () => {
    await gate().evaluateAndMaybeExecute({ sql: "SELECT wipe()", execute: true })
    expect(query.mock.calls.map(([statement]) => statement)).toEqual([
      "SET standard_conforming_strings = on",
      "BEGIN READ ONLY",
      { text: "SELECT wipe()", queryMode: "extended" },
      "COMMIT",
    ])
  })

  it("runs allowed writes with the extended protocol", async () => {
    await gate().evaluateAndMaybeExecute({ sql: "DELETE FROM t", execute: true })
    expect(query.mock.calls.map(([statement]) => statement)).toEqual([
      "SET standard_conforming_strings = on",
      { text: "DELETE FROM t", queryMode: "extended" },
    ])
  })
})
