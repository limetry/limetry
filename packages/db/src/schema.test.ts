import { getTableConfig as getPgTableConfig } from "drizzle-orm/pg-core"
import { getTableConfig as getSqliteTableConfig } from "drizzle-orm/sqlite-core"
import { describe, expect, it } from "vitest"

import * as pg from "./postgres/schema.js"
import * as sqlite from "./sqlite/schema.js"

describe("postgres schema", () => {
  it("puts every table in the configured schema", () => {
    const tables = [pg.users, pg.accessTokens, pg.rules, pg.policies, pg.governanceState, pg.auditLog]
    const configs = tables.map((table) => getPgTableConfig(table))
    expect(configs.map((config) => config.name)).toEqual([
      "limetry_users",
      "limetry_access_tokens",
      "limetry_rules",
      "limetry_policies",
      "limetry_governance_state",
      "limetry_audit_log",
    ])
    for (const config of configs) {
      expect(config.schema).toBe(process.env.DATABASE_SCHEMA_NAME?.trim() || "evaluate")
    }
  })

  it("declares unique keys, primary keys and the token foreign key", () => {
    const users = getPgTableConfig(pg.users)
    expect(users.uniqueConstraints.map((u) => u.name)).toContain("limetry_users_tenant_email")

    const tokens = getPgTableConfig(pg.accessTokens)
    const reference = tokens.foreignKeys[0]?.reference()
    expect(reference?.foreignTable).toBe(pg.users)

    const policies = getPgTableConfig(pg.policies)
    const state = getPgTableConfig(pg.governanceState)
    expect(policies.uniqueConstraints.length + policies.primaryKeys.length).toBeGreaterThan(0)
    expect(state.uniqueConstraints.length + state.primaryKeys.length).toBeGreaterThan(0)
  })
})

describe("sqlite schema", () => {
  it("defines every table with its constraints", () => {
    const tables = [
      sqlite.users,
      sqlite.accessTokens,
      sqlite.rules,
      sqlite.policies,
      sqlite.governanceState,
      sqlite.auditLog,
      sqlite.approvals,
    ]
    const configs = tables.map((table) => getSqliteTableConfig(table))
    expect(configs.map((config) => config.name)).toContain("limetry_approvals")

    const tokens = getSqliteTableConfig(sqlite.accessTokens)
    expect(tokens.foreignKeys[0]?.reference().foreignTable).toBe(sqlite.users)

    const constrained = [sqlite.users, sqlite.policies, sqlite.governanceState].map((table) => {
      const config = getSqliteTableConfig(table)
      return config.uniqueConstraints.length + config.primaryKeys.length + config.indexes.length
    })
    expect(constrained.every((count) => count > 0)).toBe(true)
  })
})
