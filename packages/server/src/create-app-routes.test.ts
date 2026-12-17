import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import request from "supertest"
import { afterAll, describe, expect, it } from "vitest"

import { createApp, prepareApp, resolvePublicDir, startServer } from "./create-app.js"
import { InMemoryUserService } from "./services/user-service.js"
import { testServerEnv } from "./test-env.js"

const env = testServerEnv()
const auth = { Authorization: `Bearer ${env.LIMETRY_BEARER_TOKEN}` }

const emptyPublic = mkdtempSync(join(tmpdir(), "limetry-public-"))
writeFileSync(join(emptyPublic, "index.html"), "<html><body>__APP_VERSION__</body></html>")

afterAll(() => {
  rmSync(emptyPublic, { recursive: true, force: true })
})

describe("resolvePublicDir", () => {
  it("honours an explicit directory containing index.html", () => {
    expect(resolvePublicDir(emptyPublic)).toBe(emptyPublic)
  })

  it("falls back to the packaged public directory", () => {
    const resolved = resolvePublicDir("/does/not/exist")
    expect(resolved).toMatch(/public$/)
  })
})

describe("createApp static and meta routes", () => {
  const app = createApp({ env })

  it("serves the landing page as html and the api root as json", async () => {
    const html = await request(app).get("/").set("Accept", "text/html")
    expect(html.status).toBe(200)
    expect(html.headers["content-type"]).toMatch(/html/)

    const json = await request(app).get("/?format=json")
    expect(json.status).toBe(200)
    expect(json.body.service).toBe("limetry-api")
    expect(json.body._links.health.href).toMatch(/\/health$/)

    const accepts = await request(app).get("/").set("Accept", "application/json")
    expect(accepts.body.service).toBe("limetry-api")

    const apiRoot = await request(app).get("/api-root")
    expect(apiRoot.body._links.self.href).toMatch(/\/api-root$/)
  })

  it("serves api root when landing is disabled", async () => {
    const lambdaApp = createApp({ env, serveLanding: false })
    const response = await request(lambdaApp).get("/").set("Accept", "text/html")
    expect(response.body.service).toBe("limetry-api")
  })

  it("serves Swagger UI pages and OpenAPI documents", async () => {
    const swagger = await request(app).get("/openapi")
    expect(swagger.status).toBe(200)
    expect(swagger.text).toContain("/openapi.yaml")

    const docs = await request(app).get("/v1/docs")
    expect(docs.text).toContain("/v1/openapi.yaml")

    for (const path of ["/openapi.yaml", "/v1/openapi.yaml"]) {
      const yaml = await request(app).get(path)
      expect(yaml.status).toBe(200)
      expect(yaml.headers["content-type"]).toMatch(/yaml/)
    }

    for (const path of ["/openapi.json", "/v1/openapi.json"]) {
      const json = await request(app).get(path)
      expect(json.status).toBe(200)
      expect(JSON.parse(json.text).info["x-limetry-app-version"]).toBeTruthy()
    }
  })

  it("redirects or 404s doc routes when the public dir lacks those files", async () => {
    const bare = createApp({ env, publicDir: emptyPublic })
    const swagger = await request(bare).get("/openapi")
    expect(swagger.status).toBe(302)
    expect(swagger.headers.location).toBe("/openapi.yaml")
    expect((await request(bare).get("/openapi.yaml")).body.error).toBe("openapi_yaml_missing")
    expect((await request(bare).get("/openapi.json")).body.error).toBe("openapi_json_missing")
  })

  it("passes through an OpenAPI JSON file that is not valid JSON", async () => {
    const dir = mkdtempSync(join(tmpdir(), "limetry-public-bad-"))
    try {
      writeFileSync(join(dir, "index.html"), "<html></html>")
      writeFileSync(join(dir, "openapi.json"), "{not json")
      const response = await request(createApp({ env, publicDir: dir }))
        .get("/openapi.json")
        .buffer(true)
        .parse((res, done) => {
          let data = ""
          res.on("data", (chunk: Buffer) => {
            data += chunk.toString()
          })
          res.on("end", () => done(null, data))
        })
      expect(response.body).toBe("{not json")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("reports health and guards metrics with scopes", async () => {
    const health = await request(app).get("/health")
    expect(health.body).toMatchObject({ ok: true, service: "limetry-server" })

    expect((await request(app).get("/metrics")).status).toBe(401)
    expect((await request(app).get("/metrics").set("Authorization", "Bearer wrong")).status).toBe(401)
    const metrics = await request(app).get("/metrics").set(auth)
    expect(metrics.status).toBe(200)
    expect(metrics.body.ok).toBe(true)
  })

  it("enforces metrics:read for API tokens", async () => {
    const userService = new InMemoryUserService()
    const scopedApp = createApp({ env, userService })
    const user = await userService.createUser("m@example.com", "pw", null, "t1", "MEMBER")
    const noScope = await userService.createAccessToken(user.id, "t1", "none", [], null)
    const withScope = await userService.createAccessToken(user.id, "t1", "m", ["metrics:read"], null)

    const denied = await request(scopedApp)
      .get("/metrics")
      .set("Authorization", `Bearer ${noScope.plaintextToken}`)
    expect(denied.status).toBe(403)
    expect(denied.body.missing_scopes).toEqual(["metrics:read"])

    const allowed = await request(scopedApp)
      .get("/metrics")
      .set("Authorization", `Bearer ${withScope.plaintextToken}`)
    expect(allowed.status).toBe(200)
  })

  it("returns JSON errors for API paths and html/text 404s elsewhere", async () => {
    const apiMissing = await request(app).get("/v1/nope")
    expect(apiMissing.status).toBe(404)
    expect(apiMissing.body.error).toBe("not_found")

    const htmlMissing = await request(app).get("/nope").set("Accept", "text/html")
    expect(htmlMissing.status).toBe(404)
    expect(htmlMissing.headers["content-type"]).toMatch(/html/)

    const textMissing = await request(app).get("/nope")
    expect(textMissing.status).toBe(404)
    expect(textMissing.text).toBe("Not Found")

    const badJson = await request(app)
      .post("/v1/rules")
      .set(auth)
      .set("Content-Type", "application/json")
      .send("{oops")
    expect(badJson.status).toBe(400)
    expect(badJson.body.error).toBe("invalid_json")

    const huge = await request(app)
      .post("/v1/rules")
      .set(auth)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ blob: "x".repeat(1_100_000) }))
    expect(huge.status).toBe(413)
    expect(huge.body.error).toBe("payload_too_large")
  })

  it("ignores an invalid load-test policy seed", () => {
    expect(() => createApp({ env: { ...env, LOAD_TEST_POLICY_JSON: "{\"bad\":true}" } })).not.toThrow()
  })
})

describe("prepareApp and startServer", () => {
  it("wires a SQLite-backed app", async () => {
    const { app, sqliteStore, postgresPool } = await prepareApp(env)
    try {
      expect(postgresPool).toBeUndefined()
      expect(sqliteStore).toBeDefined()
      const response = await request(app)
        .post("/v1/auth/register")
        .send({ email: "s@example.com", password: "pw" })
      expect(response.status).toBe(201)
    } finally {
      sqliteStore?.close()
    }
  })

  it("listens on the configured port and closes the store on shutdown", async () => {
    const server = await startServer({ ...env, LIMETRY_API_PORT: 0 })
    await new Promise<void>((resolve) => {
      if (server.listening) resolve()
      else server.once("listening", () => resolve())
    })
    const address = server.address()
    expect(address && typeof address === "object" ? address.port : 0).toBeGreaterThan(0)
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
  })
})
