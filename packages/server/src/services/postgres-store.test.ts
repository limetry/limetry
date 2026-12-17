import type { EvaluationState, PolicyEvaluationResponse } from "@limetry/sdk"
import { describe, expect, it, vi } from "vitest"

import { InMemoryAuditStore, PostgresAuditStore } from "./audit-store.js"
import {
  migratePostgres,
  POSTGRES_MIGRATION_SQL,
  PostgresGovernanceStateStore,
  PostgresPolicyRegistry,
} from "./postgres-store.js"

const policy = {
  policy_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  organization_id: "org",
  agent_id: "agent",
  allowed_action_types: ["deploy"],
  updated_at: "2026-01-01T00:00:00.000Z",
}

const key = { tenantId: "t1", agentId: "agent", policyId: policy.policy_id }

function queryReturning(...results: Array<{ rows: unknown[]; rowCount?: number }>) {
  const query = vi.fn()
  for (const result of results) {
    query.mockResolvedValueOnce({ rowCount: result.rows.length, ...result })
  }
  query.mockResolvedValue({ rows: [], rowCount: 0 })
  return query
}

describe("PostgresPolicyRegistry", () => {
  it("upserts policies and falls back to now when RETURNING is empty", async () => {
    const createdAt = new Date("2026-01-01T00:00:00Z")
    const query = queryReturning({ rows: [{ created_at: createdAt, updated_at: createdAt }] }, { rows: [] })
    const registry = new PostgresPolicyRegistry({ query } as never)

    const stored = await registry.registerPolicy("t1", policy as never)
    expect(stored.createdAt).toBe(createdAt)
    expect(query.mock.calls[0]![1]).toEqual(["t1", policy.policy_id, JSON.stringify(policy), expect.any(Date)])

    const fallback = await registry.registerPolicy("t1", policy as never)
    expect(fallback.createdAt).toBeInstanceOf(Date)
  })

  it("gets and lists policies", async () => {
    const now = new Date()
    const row = { policy_json: policy, created_at: now, updated_at: now }
    const query = queryReturning({ rows: [row] }, { rows: [] }, { rows: [row, row] })
    const registry = new PostgresPolicyRegistry({ query } as never)

    expect(await registry.getPolicy("t1", policy.policy_id)).toMatchObject({ tenantId: "t1", policy })
    expect(await registry.getPolicy("t1", "missing")).toBeNull()
    expect(await registry.listPolicies("t1")).toHaveLength(2)
  })
})

describe("PostgresGovernanceStateStore", () => {
  const state: EvaluationState = { velocity_ledger: { a: [1] } as never, replay_store: {} }

  it("reads state with an empty default and saves state", async () => {
    const query = queryReturning({ rows: [{ state_json: state }] }, { rows: [] })
    const store = new PostgresGovernanceStateStore({ query, connect: vi.fn() } as never)
    expect(await store.getState(key)).toEqual(state)
    expect(await store.getState(key)).toEqual({ velocity_ledger: {}, replay_store: {} })
    await store.saveState(key, state)
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining("INSERT INTO limetry_governance_state"), [
      "t1", "agent", policy.policy_id, JSON.stringify(state),
    ])
  })

  function client(lockedRows: unknown[]) {
    const statements: string[] = []
    const query = vi.fn(async (sql: string) => {
      statements.push(sql.trim().split(/\s+/)[0]!)
      return sql.includes("FOR UPDATE") ? { rows: lockedRows } : { rows: [] }
    })
    return { client: { query, release: vi.fn() }, statements }
  }

  it("evaluates inside a transaction and persists new state on success", async () => {
    const { client: pgClient, statements } = client([{ state_json: state }])
    const store = new PostgresGovernanceStateStore({ query: vi.fn(), connect: async () => pgClient } as never)
    const nextState = { velocity_ledger: {}, replay_store: { n: 1 } } as never
    const evaluator = vi.fn(() => ({ ok: true, state: nextState }) as unknown as PolicyEvaluationResponse)

    const result = await store.evaluateAndSave(key, evaluator)
    expect(result.ok).toBe(true)
    expect(evaluator).toHaveBeenCalledWith(state)
    expect(statements).toEqual(["BEGIN", "INSERT", "SELECT", "UPDATE", "COMMIT"])
    expect(pgClient.release).toHaveBeenCalled()
  })

  it("skips the update when evaluation is not ok and uses empty state when no row is locked", async () => {
    const { client: pgClient, statements } = client([])
    const store = new PostgresGovernanceStateStore({ query: vi.fn(), connect: async () => pgClient } as never)
    const evaluator = vi.fn(() => ({ ok: false }) as unknown as PolicyEvaluationResponse)
    await store.evaluateAndSave(key, evaluator)
    expect(evaluator).toHaveBeenCalledWith({ velocity_ledger: {}, replay_store: {} })
    expect(statements).toEqual(["BEGIN", "INSERT", "SELECT", "COMMIT"])
  })

  it("rolls back and releases when the evaluator throws", async () => {
    const { client: pgClient, statements } = client([])
    const store = new PostgresGovernanceStateStore({ query: vi.fn(), connect: async () => pgClient } as never)
    await expect(
      store.evaluateAndSave(key, () => {
        throw new Error("evaluator failed")
      }),
    ).rejects.toThrow("evaluator failed")
    expect(statements.at(-1)).toBe("ROLLBACK")
    expect(pgClient.release).toHaveBeenCalled()
  })
})

describe("migratePostgres", () => {
  it("creates the schema, sets search_path on connect, and runs migrations", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] })
    let onConnect: ((client: { query: (sql: string) => Promise<unknown> }) => void) | undefined
    const pool = {
      query,
      on: vi.fn((event: string, handler: typeof onConnect) => {
        if (event === "connect") onConnect = handler
      }),
    }
    await migratePostgres(pool as never, "evaluate")
    expect(query.mock.calls[0]![0]).toBe('CREATE SCHEMA IF NOT EXISTS "evaluate"')
    expect(query.mock.calls[1]![0]).toBe(`SET search_path TO "evaluate";${POSTGRES_MIGRATION_SQL}`)

    const clientQuery = vi.fn().mockResolvedValue({})
    onConnect?.({ query: clientQuery })
    expect(clientQuery).toHaveBeenCalledWith('SET search_path TO "evaluate"')
  })

  it("rejects unsafe schema names", async () => {
    await expect(migratePostgres({ query: vi.fn() } as never, "bad;drop")).rejects.toThrow(/Invalid Postgres schema/)
  })
})

describe("audit stores", () => {
  it("in-memory store filters by type and agent, and pages with a cursor", async () => {
    const store = new InMemoryAuditStore()
    await store.append({ tenant_id: "t1", event_type: "decision", subject_id: "s1", details: { agent_id: "a1" } })
    await store.append({ tenant_id: "t1", event_type: "decision", subject_id: "s2", details: { intent: { agent_id: "a2" } } })
    await store.append({ tenant_id: "t1", event_type: "approval", subject_id: "s3", details: { intent: null } })
    await store.append({ tenant_id: "t2", event_type: "decision", subject_id: "s4", details: {} })

    expect((await store.list("t1", {})).events).toHaveLength(3)
    expect((await store.list("t1", { event_type: "approval" })).events).toHaveLength(1)
    expect((await store.list("t1", { agent_id: "a1" })).events.map((e) => e.subject_id)).toEqual(["s1"])
    expect((await store.list("t1", { agent_id: "a2" })).events.map((e) => e.subject_id)).toEqual(["s2"])
    expect((await store.list("t1", { agent_id: "zzz" })).events).toHaveLength(0)

    const first = await store.list("t1", { limit: 2 })
    expect(first.events).toHaveLength(2)
    expect(first.next_cursor).toBeTruthy()
    const second = await store.list("t1", { limit: 2, cursor: first.next_cursor })
    expect(second.events).toHaveLength(1)
    expect(second.next_cursor).toBeUndefined()

    expect((await store.list("t1", { limit: 0, cursor: "unknown" })).events).toHaveLength(3)
    expect((await store.list("t1", { limit: 1000 })).events).toHaveLength(3)
  })

  it("postgres store appends with RETURNING and builds filtered paged queries", async () => {
    const createdAt = new Date("2026-02-02T00:00:00Z")
    const rows = [3, 2, 1].map((id) => ({
      id: String(id), tenant_id: "t1", event_type: "decision", subject_id: `s${id}`, details: {}, created_at: createdAt,
    }))
    const query = queryReturning(
      { rows: [{ id: "7", created_at: createdAt }] },
      { rows: [] },
      { rows },
      { rows: rows.slice(0, 1) },
    )
    const store = new PostgresAuditStore({ query } as never)

    const appended = await store.append({ tenant_id: "t1", event_type: "decision", subject_id: "s", details: { a: 1 } })
    expect(appended).toMatchObject({ id: "7", created_at: createdAt.toISOString() })

    const fallback = await store.append({ tenant_id: "t1", event_type: "decision", subject_id: "s", details: {} })
    expect(fallback.id).toMatch(/[0-9a-f-]{36}/)

    const page = await store.list("t1", { limit: 2, event_type: "decision", cursor: "10", agent_id: "a1" })
    expect(page.events.map((e) => e.id)).toEqual(["3", "2"])
    expect(page.next_cursor).toBe("2")
    const [sql, params] = query.mock.calls[2]!
    expect(sql).toContain("event_type = $2")
    expect(sql).toContain("id < $3::bigint")
    expect(sql).toContain("details->>'agent_id' = $4")
    expect(params).toEqual(["t1", "decision", "10", "a1", 3])

    const last = await store.list("t1", {})
    expect(last.next_cursor).toBeUndefined()
    expect(query.mock.calls[3]![1]).toEqual(["t1", 51])
  })
})
