import { describe, expect, it } from "vitest"

import { PostgresUserService } from "./postgres-user-service.js"

type Row = Record<string, unknown>

/**
 * Minimal pg Pool stand-in that understands the statements PostgresUserService
 * issues, backed by in-memory tables. Keeps the SQL contract under test without
 * requiring a live database in CI.
 */
class FakePool {
  readonly users: Row[] = []
  readonly tokens: Row[] = []
  readonly rules: Row[] = []
  readonly statements: string[] = []

  async query(sql: string, params: unknown[] = []): Promise<{ rows: Row[]; rowCount: number }> {
    const text = sql.replace(/\s+/g, " ").trim()
    this.statements.push(text)
    const now = new Date()

    if (text.startsWith("INSERT INTO limetry_users")) {
      const [id, tenant_id, email, name, password_hash, role] = params
      const row = { id, tenant_id, email, name, password_hash, role, is_active: true, created_at: now, updated_at: now }
      this.users.push(row)
      return { rows: [row], rowCount: 1 }
    }
    if (text.startsWith("SELECT * FROM limetry_users WHERE id")) {
      return this.result(this.users.filter((u) => u.id === params[0]))
    }
    if (text.startsWith("SELECT * FROM limetry_users WHERE tenant_id")) {
      return this.result(this.users.filter((u) => u.tenant_id === params[0] && u.email === params[1]))
    }
    if (text.startsWith("UPDATE limetry_users SET name")) {
      const user = this.users.find((u) => u.id === params[0])
      if (user) user.name = params[1]
      return this.result(user ? [user] : [])
    }
    if (text.startsWith("UPDATE limetry_users SET password_hash")) {
      const user = this.users.find((u) => u.id === params[0])
      if (user) user.password_hash = params[1]
      return this.result(user ? [user] : [])
    }
    if (text.startsWith("INSERT INTO limetry_access_tokens")) {
      const [id, tenant_id, user_id, name, token, scopes, expires_at] = params
      const row = {
        id, tenant_id, user_id, name, token,
        scopes: JSON.parse(String(scopes)),
        is_active: true,
        expires_at,
        last_used_at: null,
        created_at: now,
        updated_at: now,
      }
      this.tokens.push(row)
      return { rows: [row], rowCount: 1 }
    }
    if (text.startsWith("SELECT * FROM limetry_access_tokens WHERE id")) {
      return this.result(this.tokens.filter((t) => t.id === params[0]))
    }
    if (text.startsWith("SELECT * FROM limetry_access_tokens WHERE token")) {
      return this.result(
        this.tokens.filter(
          (t) => t.token === params[0] && t.is_active
            && (t.expires_at === null || (t.expires_at as Date) >= now),
        ),
      )
    }
    if (text.startsWith("UPDATE limetry_access_tokens SET last_used_at")) {
      const token = this.tokens.find((t) => t.id === params[0])
      if (token) token.last_used_at = now
      return this.result(token ? [token] : [])
    }
    if (text.startsWith("SELECT * FROM limetry_access_tokens WHERE user_id")) {
      return this.result(this.tokens.filter((t) => t.user_id === params[0]))
    }
    if (text.startsWith("UPDATE limetry_access_tokens SET is_active = FALSE")) {
      const token = this.tokens.find((t) => t.id === params[0])
      if (token) token.is_active = false
      return { rows: [], rowCount: token ? 1 : 0 }
    }
    if (text.startsWith("INSERT INTO limetry_rules")) {
      const [id, tenant_id, name, description, condition, action, priority] = params
      const row = { id, tenant_id, name, description, condition, action, is_active: true, priority, created_at: now, updated_at: now }
      this.rules.push(row)
      return { rows: [row], rowCount: 1 }
    }
    if (text.startsWith("SELECT * FROM limetry_rules WHERE id")) {
      return this.result(this.rules.filter((r) => r.id === params[0]))
    }
    if (text.startsWith("SELECT * FROM limetry_rules WHERE tenant_id")) {
      return this.result(
        this.rules
          .filter((r) => r.tenant_id === params[0])
          .sort((a, b) => Number(b.priority) - Number(a.priority)),
      )
    }
    if (text.startsWith("UPDATE limetry_rules SET")) {
      const rule = this.rules.find((r) => r.id === params[0])
      if (rule) {
        Object.assign(rule, {
          name: params[1], description: params[2], condition: params[3],
          action: params[4], priority: params[5], is_active: params[6],
        })
      }
      return this.result(rule ? [rule] : [])
    }
    if (text.startsWith("DELETE FROM limetry_rules")) {
      const index = this.rules.findIndex((r) => r.id === params[0])
      if (index >= 0) this.rules.splice(index, 1)
      return { rows: [], rowCount: index >= 0 ? 1 : 0 }
    }
    throw new Error(`Unexpected SQL: ${text}`)
  }

  private result(rows: Row[]) {
    return { rows, rowCount: rows.length }
  }
}

function make() {
  const pool = new FakePool()
  return { pool, service: new PostgresUserService(pool as never) }
}

describe("PostgresUserService", () => {
  it("creates users with lowercased email and verifies passwords", async () => {
    const { pool, service } = make()
    const user = await service.createUser("Ada@Example.com", "s3cret", "Ada", "t1")
    expect(user).toMatchObject({ email: "ada@example.com", role: "MEMBER", tenantId: "t1", isActive: true })
    expect(user.id).toMatch(/^user_[0-9a-f]{24}$/)
    expect(pool.users[0]!.password_hash).not.toBe("s3cret")

    expect(await service.getUserById(user.id)).toMatchObject({ id: user.id })
    expect(await service.getUserById("nope")).toBeNull()
    expect(await service.getUserByEmail("t1", "ADA@example.com")).toMatchObject({ id: user.id })
    expect(await service.getUserByEmail("t2", "ada@example.com")).toBeNull()

    expect(service.verifyPassword(user, "s3cret")).toBe(true)
    expect(service.verifyPassword(user, "wrong")).toBe(false)

    const admin = await service.createUser("root@example.com", "pw", null, "t1", "ADMIN")
    expect(admin.role).toBe("ADMIN")
  })

  it("updates names and changes passwords only with the old password", async () => {
    const { pool, service } = make()
    const user = await service.createUser("a@b.c", "old", null, "t1")

    const unchanged = await service.updateUser(user.id, {})
    expect(unchanged?.name).toBeNull()
    expect(pool.statements.some((s) => s.startsWith("UPDATE limetry_users SET name"))).toBe(false)

    expect((await service.updateUser(user.id, { name: "New" }))?.name).toBe("New")
    expect(await service.updateUser("missing", { name: "x" })).toBeNull()

    expect(await service.changePassword(user.id, "wrong", "new")).toBe(false)
    expect(await service.changePassword("missing", "old", "new")).toBe(false)
    expect(await service.changePassword(user.id, "old", "new")).toBe(true)
    const reloaded = await service.getUserById(user.id)
    expect(service.verifyPassword(reloaded!, "new")).toBe(true)
  })

  it("issues hashed access tokens, looks them up by value, and revokes them", async () => {
    const { pool, service } = make()
    const created = await service.createAccessToken("u1", "t1", "ci", ["rules:read"])
    expect(created.plaintextToken).toMatch(/^limetry_[0-9a-f]{48}$/)
    expect(created.record.tokenHash).not.toBe(created.plaintextToken)
    expect(created.record.scopes).toEqual(["rules:read"])
    expect(created.record.expiresAt).toBeNull()

    const found = await service.getAccessTokenByValue(created.plaintextToken)
    expect(found?.id).toBe(created.record.id)
    expect(pool.tokens[0]!.last_used_at).toBeInstanceOf(Date)
    expect(await service.getAccessTokenByValue("limetry_bogus")).toBeNull()

    const expired = await service.createAccessToken("u1", "t1", "old", [], new Date(Date.now() - 1000))
    expect(await service.getAccessTokenByValue(expired.plaintextToken)).toBeNull()

    expect(await service.getAccessToken(created.record.id)).toMatchObject({ name: "ci" })
    expect(await service.getAccessToken("missing")).toBeNull()
    expect(await service.listUserTokens("u1")).toHaveLength(2)

    expect(await service.revokeToken(created.record.id)).toBe(true)
    expect(await service.revokeToken("missing")).toBe(false)
    expect(await service.getAccessTokenByValue(created.plaintextToken)).toBeNull()
  })

  it("creates, lists, updates and deletes rules", async () => {
    const { service } = make()
    const low = await service.createRule("t1", "low", null, "true", "allow")
    const high = await service.createRule("t1", "high", "desc", "x > 1", "deny", 10)
    expect(low.priority).toBe(0)
    expect(high.description).toBe("desc")

    expect((await service.listTenantRules("t1")).map((r) => r.name)).toEqual(["high", "low"])
    expect(await service.getRule("missing")).toBeNull()

    const updated = await service.updateRule(low.id, { name: "renamed", isActive: false })
    expect(updated).toMatchObject({ name: "renamed", isActive: false, condition: "true", priority: 0 })

    const cleared = await service.updateRule(high.id, { description: null, priority: 1, action: "allow", condition: "y" })
    expect(cleared).toMatchObject({ description: null, priority: 1, action: "allow", condition: "y" })

    expect(await service.updateRule("missing", { name: "x" })).toBeNull()
    expect(await service.deleteRule(low.id)).toBe(true)
    expect(await service.deleteRule(low.id)).toBe(false)
  })
})
