import request from "supertest"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createApp } from "../create-app.js"
import { loadEnv } from "../env.js"

describe("local CLI setup", () => {
  const env = loadEnv({
    NODE_ENV: "test",
    LIMETRY_BEARER_TOKEN: "test-bearer-token-at-least-16",
    JWT_SECRET: "your-jwt-secret-change-in-production",
  })

  const form = { redirect_uri: "http://127.0.0.1:9/oauth/callback", state: "state-1" }

  /** Calls all three setup routes with the given headers and returns the statuses. */
  async function setupStatuses(headers: Record<string, string>): Promise<number[]> {
    const app = createApp({ env })
    const page = await request(app).get("/cli/setup").query(form).set(headers)
    const created = await request(app).post("/v1/setup/cli-token").type("form").set(headers).send(form)
    const exchanged = await request(app).post("/v1/setup/cli-token/exchange").set(headers).send({ code: "x" })
    return [page.status, created.status, exchanged.status]
  }

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("rejects a bearer token that does not match and accepts the server token", async () => {
    const app = createApp({ env })
    const rejected = await request(app)
      .get("/v1/rules")
      .set("Authorization", "Bearer not-the-server-token")
    expect(rejected.status).toBe(401)

    const accepted = await request(app)
      .get("/v1/rules")
      .set("Authorization", `Bearer ${env.LIMETRY_BEARER_TOKEN}`)
    expect(accepted.status).toBe(200)
  })

  it("mints a loopback CLI token after the confirm form", async () => {
    const app = createApp({ env })
    const page = await request(app).get("/cli/setup").query({
      redirect_uri: "http://127.0.0.1:9/oauth/callback",
      state: "state-1",
    })
    expect(page.status).toBe(200)
    expect(page.text).toContain("Create CLI token")

    const created = await request(app)
      .post("/v1/setup/cli-token")
      .type("form")
      .send({ redirect_uri: "http://127.0.0.1:9/oauth/callback", state: "state-1" })
    expect(created.status).toBe(303)
    const location = new URL(created.headers.location ?? "")
    const code = location.searchParams.get("code") ?? ""
    expect(code.length).toBeGreaterThan(10)

    const exchanged = await request(app)
      .post("/v1/setup/cli-token/exchange")
      .send({ code })
    expect(exchanged.status).toBe(200)
    const token = exchanged.body.token as string
    const authed = await request(app)
      .get("/v1/rules")
      .set("Authorization", `Bearer ${token}`)
    expect(authed.status).toBe(200)
  })
  it.each([undefined, "", "staging", "production"])("is disabled when NODE_ENV is %j", async (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv)
    expect(await setupStatuses({})).toEqual([404, 404, 404])
  })

  it("is enabled when NODE_ENV is development", async () => {
    vi.stubEnv("NODE_ENV", "development")
    expect(await setupStatuses({})).toEqual([200, 303, 401])
  })

  it.each([
    "Forwarded",
    "X-Forwarded-For",
    "X-Forwarded-Host",
    "X-Forwarded-Proto",
    "X-Real-IP",
    "Via",
    "CF-Connecting-IP",
    "True-Client-IP",
    "X-Client-IP",
    "X-Cluster-Client-IP",
    "Fly-Client-IP",
    "X-Envoy-External-Address",
    "X-Original-Forwarded-For",
  ])("refuses requests that carry %s", async (header) => {
    expect(await setupStatuses({ [header]: "127.0.0.1" })).toEqual([404, 404, 404])
  })

  it.each(["localhost", "LOCALHOST:3810", "127.0.0.1:3810", "[::1]:3810"])(
    "accepts the loopback host %s",
    async (host) => {
      expect(await setupStatuses({ Host: host })).toEqual([200, 303, 401])
    },
  )

  it.each(["api.example.com", "localhost.example.com", "127.0.0.1.example.com:3810", "user@localhost", "0.0.0.0:3810"])(
    "refuses the host %s",
    async (host) => {
      expect(await setupStatuses({ Host: host })).toEqual([404, 404, 404])
    },
  )

  it.each([
    { Origin: "https://example.com" },
    { Origin: "null" },
    { Origin: "http://localhost:3000" },
    { Origin: "https://localhost:3810" },
    { "Sec-Fetch-Site": "cross-site" },
    { "Sec-Fetch-Site": "same-site" },
    { Origin: "http://localhost:3810", "Sec-Fetch-Site": "cross-site" },
  ])("does not mint a code for a cross-site form post %j", async (headers) => {
    const created = await request(createApp({ env }))
      .post("/v1/setup/cli-token")
      .type("form")
      .set({ Host: "localhost:3810", ...headers })
      .send(form)
    expect(created.status).toBe(403)
    expect(created.headers.location).toBeUndefined()
  })

  it("mints a code for a same-origin form post", async () => {
    const created = await request(createApp({ env }))
      .post("/v1/setup/cli-token")
      .type("form")
      .set({ Host: "localhost:3810", Origin: "http://localhost:3810", "Sec-Fetch-Site": "same-origin" })
      .send(form)
    expect(created.status).toBe(303)
  })
})
