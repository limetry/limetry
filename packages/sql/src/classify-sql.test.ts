import { describe, expect, it, vi } from "vitest"

import { actionTypeForSqlClass, classifySql, countSqlStatements } from "./classify-sql.js"
import { SqlActionGate } from "./gate.js"

const LONG_TAG = `$${"a".repeat(100)}$`

describe("classifySql", () => {
  it("classifies select as read", () => {
    expect(classifySql("SELECT * FROM users")).toBe("read")
    expect(actionTypeForSqlClass("read")).toBe("sql.read")
  })

  it("classifies insert/update/delete as write", () => {
    expect(classifySql("INSERT INTO users(id) VALUES (1)")).toBe("write")
    expect(classifySql("UPDATE users SET name='a'")).toBe("write")
    expect(classifySql("DELETE FROM users")).toBe("write")
  })

  it("classifies ddl statements", () => {
    expect(classifySql("DROP TABLE users")).toBe("ddl")
    expect(actionTypeForSqlClass("ddl")).toBe("sql.ddl")
  })

  it("treats unknown statements as unknown", () => {
    expect(classifySql("VACUUM FULL")).toBe("unknown")
    expect(classifySql("")).toBe("unknown")
    expect(classifySql("-- only a comment")).toBe("unknown")
  })

  it.each([
    ["data-modifying CTE", "WITH x AS (DELETE FROM t RETURNING *) SELECT * FROM x", "write"],
    ["CTE before a write", "WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x", "write"],
    ["EXPLAIN ANALYZE of a write", "EXPLAIN (ANALYZE) DELETE FROM t", "write"],
    ["EXPLAIN ANALYZE of CREATE TABLE AS", "EXPLAIN ANALYZE CREATE TABLE t AS SELECT 1", "ddl"],
    ["EXPLAIN ANALYZE of a prepared statement", "EXPLAIN ANALYZE EXECUTE wipe", "write"],
    ["SELECT INTO", "SELECT * INTO copy_of_t FROM t", "ddl"],
    ["procedure call", "CALL rebuild()", "ddl"],
    ["statement after a Unicode-space identifier", "SELECT 1 AS \u00a0$$; DROP TABLE t; SELECT 1 AS \u00a0$$", "ddl"],
    ["statement after a continued escape string", "SELECT E'a'\n'\\''; DROP TABLE t --'", "ddl"],
    [
      "CTE between long dollar-quoted strings",
      `WITH a AS (SELECT ${LONG_TAG} ' ${LONG_TAG}), b AS (DELETE FROM t RETURNING 1) SELECT ${LONG_TAG} ' ${LONG_TAG}`,
      "write",
    ],
    ["DO block", "DO $$ BEGIN DROP TABLE t; END $$", "ddl"],
    ["statement after a read", "SELECT 1; DROP TABLE t", "ddl"],
    ["statement after a commented semicolon", "SELECT 1 /* ; */; DELETE FROM t", "write"],
    ["nested comment before a write", "/* /* */ SELECT */ DELETE FROM t", "write"],
    ["write hidden behind an escaped quote", "SELECT E'\\'' ; DROP TABLE t --'", "ddl"],
    ["write after a string ending in a backslash", "SELECT '\\'; DROP TABLE t --'", "ddl"],
    ["COPY to a program", "COPY t TO PROGRAM 'curl x'", "ddl"],
    ["COPY from a file", "COPY t (stdin) FROM '/etc/passwd' WITH (FORMAT csv)", "ddl"],
    ["COPY of a query to a file", "COPY (SELECT a FROM stdin) TO '/tmp/x'", "ddl"],
    ["COPY from the client", "COPY t (a, b) FROM STDIN WITH (FORMAT csv)", "write"],
    ["COPY of a query to the client", "COPY (SELECT a FROM t) TO STDOUT", "write"],
    ["server file read", "SELECT pg_catalog.pg_read_file('/etc/passwd')", "ddl"],
    ["quoted server file read", "SELECT \"pg_read_file\"('/etc/passwd')", "ddl"],
    ["server file read in an insert", "INSERT INTO t SELECT pg_ls_dir('/')", "ddl"],
    ["escaped identifier", "SELECT U&\"pg\\005fread_file\"('/etc/passwd')", "unknown"],
    ["query in a string", "SELECT query_to_xml('SELECT 1', true, true, '')", "ddl"],
    ["query to another database", "SELECT * FROM dblink_exec('x', 'DROP TABLE t')", "ddl"],
    ["write after an identifier containing a dollar sign", "SELECT a$b$; DROP TABLE t; SELECT a$b$", "ddl"],
  ])("does not treat a %s as a read", (_name, sql, expected) => {
    expect(classifySql(sql)).toBe(expected)
  })

  it.each([
    "SELECT 'delete; drop table t' AS note",
    "SELECT \"delete\" FROM t",
    "SELECT $q$ insert into t; $q$",
    "SELECT updated_at, deleted_at FROM t -- update later",
    "(SELECT 1) UNION (SELECT 2);",
    "WITH x AS (SELECT 1) SELECT * FROM x",
    "EXPLAIN ANALYZE SELECT * FROM t",
    "TABLE t",
    "SELECT 'pg_read_file' AS note, program FROM t",
    "SELECT * FROM \"copy\" -- pg_read_file()",
  ])("still treats %s as a read", (sql) => {
    expect(classifySql(sql)).toBe("read")
    expect(countSqlStatements(sql)).toBe(1)
  })
})

describe("SqlActionGate", () => {
  it("dry-runs writes and records pending approvals", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        approved: false,
        decision: "approval_required",
        reasons: ["requires approval"],
        decision_id: "dec-1",
        approval_id: "appr-1",
      }),
    })) as unknown as typeof fetch

    const gate = new SqlActionGate({
      connectionString: "postgres://local/db",
      apiKey: "token",
      baseUrl: "http://localhost:3810",
      policyId: "11111111-1111-4111-8111-111111111111",
      dryRun: true,
      fetch: fetchMock,
      queryRunner: async () => {
        throw new Error("should not execute")
      },
    })

    const result = await gate.evaluateAndMaybeExecute({
      sql: "DELETE FROM users WHERE id = 1",
      execute: true,
    })

    expect(result.executed).toBe(false)
    expect(result.evaluation.decision).toBe("approval_required")
    expect(gate.listPending()).toHaveLength(1)
  })

  it("executes allowed reads when dryRun is false", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        approved: true,
        decision: "allow",
        reasons: [],
        decision_id: "dec-2",
      }),
    })) as unknown as typeof fetch

    const gate = new SqlActionGate({
      connectionString: "postgres://local/db",
      apiKey: "token",
      baseUrl: "http://localhost:3810",
      policyId: "11111111-1111-4111-8111-111111111111",
      dryRun: false,
      fetch: fetchMock,
      queryRunner: async () => ({ rows: [{ id: 1 }] }),
    })

    const result = await gate.evaluateAndMaybeExecute({
      sql: "SELECT id FROM users",
      execute: true,
    })

    expect(result.executed).toBe(true)
    expect(result.rows).toEqual({ rows: [{ id: 1 }] })
  })

  function allowingGate(dryRun: boolean) {
    const queryRunner = vi.fn(async () => ({ rows: [] }))
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, approved: true, decision: "allow", reasons: [], decision_id: "dec-3" }),
    }))
    const gate = new SqlActionGate({
      connectionString: "postgres://local/db",
      apiKey: "token",
      baseUrl: "http://localhost:3810",
      policyId: "11111111-1111-4111-8111-111111111111",
      dryRun,
      fetch: fetchMock as unknown as typeof fetch,
      queryRunner,
    })
    return { gate, queryRunner, fetchMock }
  }

  it("does not let a call turn off the operator's dry-run", async () => {
    const { gate, queryRunner } = allowingGate(true)
    const result = await gate.evaluateAndMaybeExecute({ sql: "SELECT 1", execute: true, dryRun: false })
    expect(result).toMatchObject({ dryRun: true, executed: false })
    expect(queryRunner).not.toHaveBeenCalled()
  })

  it("lets a call opt in to dry-run", async () => {
    const { gate, queryRunner } = allowingGate(false)
    const result = await gate.evaluateAndMaybeExecute({ sql: "SELECT 1", execute: true, dryRun: true })
    expect(result).toMatchObject({ dryRun: true, executed: false })
    expect(queryRunner).not.toHaveBeenCalled()
  })

  it("rejects several statements before evaluating them", async () => {
    const { gate, queryRunner, fetchMock } = allowingGate(false)
    await expect(gate.evaluateAndMaybeExecute({ sql: "SELECT 1; SELECT 2", execute: true }))
      .rejects.toThrow("Only one SQL statement")
    expect(fetchMock).not.toHaveBeenCalled()
    expect(queryRunner).not.toHaveBeenCalled()
  })
})
