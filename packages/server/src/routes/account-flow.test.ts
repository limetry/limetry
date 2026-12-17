import jwt from "jsonwebtoken"
import request from "supertest"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createApp } from "../create-app.js"
import { SqliteStore } from "../services/sqlite-store.js"
import { InMemoryUserService, type UserService } from "../services/user-service.js"
import { testServerEnv } from "../test-env.js"

const env = testServerEnv()

type Backend = {
  name: string
  make: () => { userService: UserService; close: () => void }
}

const backends: Backend[] = [
  {
    name: "in-memory",
    make: () => ({ userService: new InMemoryUserService(), close: () => {} }),
  },
  {
    name: "sqlite",
    make: () => {
      const store = SqliteStore.open(":memory:")
      return { userService: store.userService, close: () => store.close() }
    },
  },
]

describe.each(backends)("account, token and rule routes ($name)", ({ make }) => {
  let close: () => void = () => {}

  afterEach(() => {
    close()
  })

  function setup() {
    const made = make()
    close = made.close
    return { app: createApp({ env, userService: made.userService }), userService: made.userService }
  }

  async function register(app: ReturnType<typeof setup>["app"], email = "ada@example.com") {
    const response = await request(app)
      .post("/v1/auth/register")
      .send({ email, password: "correct horse battery", name: "Ada" })
    expect(response.status).toBe(201)
    return response.body as {
      token: string
      user: { id: string; email: string; tenantId: string; name: string | null }
    }
  }

  it("validates register and login input", async () => {
    const { app } = setup()

    const missing = await request(app).post("/v1/auth/register").send({ email: "a@b.c" })
    expect(missing.status).toBe(400)
    expect(missing.body.error).toMatch(/required/)

    const registered = await register(app)
    expect(registered.user.email).toBe("ada@example.com")
    expect(registered.user.name).toBe("Ada")

    const noPassword = await request(app).post("/v1/auth/login").send({ email: "ada@example.com" })
    expect(noPassword.status).toBe(400)

    const noTenant = await request(app)
      .post("/v1/auth/login")
      .send({ email: "ada@example.com", password: "x" })
    expect(noTenant.status).toBe(400)
    expect(noTenant.body.error).toMatch(/tenantId/)

    const wrongPassword = await request(app).post("/v1/auth/login").send({
      email: "ada@example.com",
      password: "wrong",
      tenantId: registered.user.tenantId,
    })
    expect(wrongPassword.status).toBe(401)

    const unknownUser = await request(app).post("/v1/auth/login").send({
      email: "nobody@example.com",
      password: "x",
      tenantId: registered.user.tenantId,
    })
    expect(unknownUser.status).toBe(401)

    const login = await request(app).post("/v1/auth/login").send({
      email: "ada@example.com",
      password: "correct horse battery",
      tenantId: registered.user.tenantId,
    })
    expect(login.status).toBe(200)
    expect(login.body.user.id).toBe(registered.user.id)
  })

  it("returns 400 when registration fails in the user service", async () => {
    const { app, userService } = setup()
    vi.spyOn(userService, "createUser").mockRejectedValueOnce(new Error("duplicate email"))
    const response = await request(app)
      .post("/v1/auth/register")
      .send({ email: "a@b.c", password: "pw" })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe("duplicate email")
  })

  it("reads and updates the profile, and revokes the JWT on logout", async () => {
    const { app } = setup()
    const { token } = await register(app)

    const noHeader = await request(app).get("/v1/profile")
    expect(noHeader.status).toBe(401)

    const badToken = await request(app).get("/v1/profile").set("Authorization", "Bearer nope")
    expect(badToken.status).toBe(401)
    expect(badToken.body.error).toBe("Invalid token")

    const profile = await request(app).get("/v1/profile").set("Authorization", `Bearer ${token}`)
    expect(profile.status).toBe(200)
    expect(profile.body).toMatchObject({ email: "ada@example.com", name: "Ada", isActive: true })

    const updated = await request(app)
      .patch("/v1/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Ada L." })
    expect(updated.status).toBe(200)
    expect(updated.body.name).toBe("Ada L.")

    const logout = await request(app).post("/v1/auth/logout").set("Authorization", `Bearer ${token}`)
    expect(logout.status).toBe(204)

    const afterLogout = await request(app).get("/v1/profile").set("Authorization", `Bearer ${token}`)
    expect(afterLogout.status).toBe(401)
    expect(afterLogout.body.error).toBe("Token revoked")

    const rulesAfterLogout = await request(app)
      .get("/v1/rules")
      .set("Authorization", `Bearer ${token}`)
    expect(rulesAfterLogout.status).toBe(401)
    expect(rulesAfterLogout.body.error).toBe("Token revoked")
  })

  it("returns 404 for a profile whose user no longer exists", async () => {
    const { app } = setup()
    const ghost = jwt.sign(
      { userId: "missing", tenantId: "t", email: "ghost@example.com" },
      env.JWT_SECRET,
    )
    const read = await request(app).get("/v1/profile").set("Authorization", `Bearer ${ghost}`)
    expect(read.status).toBe(404)
    const write = await request(app)
      .patch("/v1/profile")
      .set("Authorization", `Bearer ${ghost}`)
      .send({ name: "x" })
    expect(write.status).toBe(404)
  })

  it("surfaces user-service failures as 500 on profile and token routes", async () => {
    const { app, userService } = setup()
    const { token } = await register(app)
    const auth = { Authorization: `Bearer ${token}` }

    vi.spyOn(userService, "getUserById").mockRejectedValueOnce(new Error("db down"))
    expect((await request(app).get("/v1/profile").set(auth)).status).toBe(500)

    vi.spyOn(userService, "updateUser").mockRejectedValueOnce(new Error("db down"))
    expect((await request(app).patch("/v1/profile").set(auth).send({ name: "x" })).status).toBe(500)

    vi.spyOn(userService, "createAccessToken").mockRejectedValueOnce(new Error("db down"))
    expect((await request(app).post("/v1/tokens").set(auth).send({ name: "t" })).status).toBe(500)

    vi.spyOn(userService, "listUserTokens").mockRejectedValueOnce(new Error("db down"))
    expect((await request(app).get("/v1/tokens").set(auth)).status).toBe(500)

    vi.spyOn(userService, "getAccessToken").mockRejectedValueOnce("not an error")
    const revoke = await request(app).delete("/v1/tokens/abc").set(auth)
    expect(revoke.status).toBe(500)
    expect(revoke.body.error).toBe("Failed to revoke token")
  })

  it("creates, lists and revokes access tokens, scoped per user", async () => {
    const { app } = setup()
    const ada = await register(app)
    const bob = await register(app, "bob@example.com")
    const adaAuth = { Authorization: `Bearer ${ada.token}` }

    const noName = await request(app).post("/v1/tokens").set(adaAuth).send({})
    expect(noName.status).toBe(400)

    const expiresAt = new Date(Date.now() + 86_400_000).toISOString()
    const created = await request(app)
      .post("/v1/tokens")
      .set(adaAuth)
      .send({ name: "ci", scopes: ["rules:read"], expiresAt })
    expect(created.status).toBe(201)
    expect(created.body.token).toBeTruthy()
    expect(created.body.scopes).toEqual(["rules:read"])
    expect(created.body.expiresAt).toBe(expiresAt)

    const noExpiry = await request(app).post("/v1/tokens").set(adaAuth).send({ name: "local" })
    expect(noExpiry.status).toBe(201)
    expect(noExpiry.body.expiresAt).toBeNull()
    expect(noExpiry.body.scopes).toEqual([])

    const list = await request(app).get("/v1/tokens").set(adaAuth)
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(2)
    expect(list.body.every((token: { token: string }) => token.token === "")).toBe(true)

    const bobRevoke = await request(app)
      .delete(`/v1/tokens/${created.body.id}`)
      .set("Authorization", `Bearer ${bob.token}`)
    expect(bobRevoke.status).toBe(404)

    const revoke = await request(app).delete(`/v1/tokens/${created.body.id}`).set(adaAuth)
    expect(revoke.status).toBe(204)

    const useRevoked = await request(app)
      .get("/v1/rules")
      .set("Authorization", `Bearer ${created.body.token}`)
    expect(useRevoked.status).toBe(401)
  })

  it("runs rule CRUD with tenant isolation and scope checks", async () => {
    const { app } = setup()
    const ada = await register(app)
    const bob = await register(app, "bob@example.com")
    const adaAuth = { Authorization: `Bearer ${ada.token}` }
    const bobAuth = { Authorization: `Bearer ${bob.token}` }

    expect((await request(app).get("/v1/rules")).status).toBe(401)
    expect((await request(app).post("/v1/rules").set(adaAuth).send({ name: "x" })).status).toBe(400)

    const created = await request(app).post("/v1/rules").set(adaAuth).send({
      name: "block-prod",
      description: "No prod deploys",
      condition: "action_type == deploy",
      action: "deny",
      priority: 5,
    })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: "block-prod",
      description: "No prod deploys",
      action: "deny",
      priority: 5,
      isActive: true,
    })
    const ruleId = created.body.id as string

    const minimal = await request(app)
      .post("/v1/rules")
      .set(adaAuth)
      .send({ name: "allow", condition: "true", action: "allow" })
    expect(minimal.status).toBe(201)
    expect(minimal.body.priority).toBe(0)
    expect(minimal.body.description).toBeUndefined()

    const list = await request(app).get("/v1/rules").set(adaAuth)
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(2)

    expect((await request(app).get("/v1/rules").set(bobAuth)).body).toHaveLength(0)

    const got = await request(app).get(`/v1/rules/${ruleId}`).set(adaAuth)
    expect(got.status).toBe(200)
    expect(got.body.id).toBe(ruleId)
    expect((await request(app).get(`/v1/rules/${ruleId}`).set(bobAuth)).status).toBe(404)
    expect((await request(app).get("/v1/rules/missing").set(adaAuth)).status).toBe(404)

    const patched = await request(app)
      .patch(`/v1/rules/${ruleId}`)
      .set(adaAuth)
      .send({ priority: 9, isActive: false })
    expect(patched.status).toBe(200)
    expect(patched.body.priority).toBe(9)
    expect(patched.body.isActive).toBe(false)
    expect((await request(app).patch(`/v1/rules/${ruleId}`).set(bobAuth).send({})).status).toBe(404)

    // Read-only API token can list but not write.
    const readToken = await request(app)
      .post("/v1/tokens")
      .set(adaAuth)
      .send({ name: "reader", scopes: ["rules:read"] })
    const readerAuth = { Authorization: `Bearer ${readToken.body.token}` }
    const readerList = await request(app).get("/v1/rules").set(readerAuth)
    expect(readerList.status).toBe(200)
    expect(readerList.body).toHaveLength(2)
    const readerWrite = await request(app)
      .post("/v1/rules")
      .set(readerAuth)
      .send({ name: "n", condition: "true", action: "deny" })
    expect(readerWrite.status).toBe(403)
    expect(readerWrite.body.code).toBe("insufficient_scope")

    expect((await request(app).delete(`/v1/rules/${ruleId}`).set(bobAuth)).status).toBe(404)
    expect((await request(app).delete(`/v1/rules/${ruleId}`).set(adaAuth)).status).toBe(204)
    expect((await request(app).get(`/v1/rules/${ruleId}`).set(adaAuth)).status).toBe(404)
  })

  it("lets the static bearer token manage default-tenant rules", async () => {
    const { app } = setup()
    const auth = { Authorization: `Bearer ${env.LIMETRY_BEARER_TOKEN}` }
    const created = await request(app)
      .post("/v1/rules")
      .set(auth)
      .send({ name: "admin-rule", condition: "true", action: "allow" })
    expect(created.status).toBe(201)
    const list = await request(app).get("/v1/rules").set(auth)
    expect(list.body.map((rule: { name: string }) => rule.name)).toEqual(["admin-rule"])
  })

  it("maps rule-store failures to 500", async () => {
    const { app, userService } = setup()
    const { token } = await register(app)
    const auth = { Authorization: `Bearer ${token}` }

    vi.spyOn(userService, "createRule").mockRejectedValueOnce(new Error("boom"))
    const create = await request(app)
      .post("/v1/rules")
      .set(auth)
      .send({ name: "n", condition: "true", action: "deny" })
    expect(create.status).toBe(500)
    expect(create.body.error).toBe("boom")

    vi.spyOn(userService, "listTenantRules").mockRejectedValueOnce(new Error("boom"))
    expect((await request(app).get("/v1/rules").set(auth)).status).toBe(500)

    vi.spyOn(userService, "getRule").mockRejectedValueOnce(new Error("boom"))
    expect((await request(app).get("/v1/rules/x").set(auth)).status).toBe(500)

    vi.spyOn(userService, "getRule").mockRejectedValueOnce(new Error("boom"))
    expect((await request(app).patch("/v1/rules/x").set(auth).send({})).status).toBe(500)

    vi.spyOn(userService, "getRule").mockRejectedValueOnce(new Error("boom"))
    expect((await request(app).delete("/v1/rules/x").set(auth)).status).toBe(500)
  })
})
