import * as pulumi from "@pulumi/pulumi"
import { beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  execFileSync: vi.fn(),
}))

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>()
  return {
    ...actual,
    existsSync: (path: string) => (String(path).endsWith("lambda-bundle/lambda.js") ? true : actual.existsSync(path)),
  }
})

type Created = { type: string; name: string; inputs: Record<string, unknown>; import?: string }
const created: Created[] = []
const calls: Array<{ token: string; inputs: Record<string, unknown> }> = []
const state = { zones: [{ id: "cf-zone" }] as Array<{ id: string }>, existingRecordId: "existing-1" as string | undefined }

function value<T>(output: pulumi.Input<T> | undefined): Promise<pulumi.Unwrap<T>> {
  return new Promise((resolve, reject) => {
    pulumi.output(output as pulumi.Input<T>).apply((resolved) => resolve(resolved))
    setTimeout(() => reject(new Error("output did not resolve")), 2000)
  })
}

beforeAll(async () => {
  await pulumi.runtime.setMocks({
    newResource(args) {
      created.push({ type: args.type, name: args.name, inputs: args.inputs })
      const extra: Record<string, unknown> = {}
      if (args.type === "aws:acm/certificate:Certificate") {
        extra.domainValidationOptions = [
          { resourceRecordName: "_v.api.example.com.", resourceRecordType: "CNAME", resourceRecordValue: "_x.acm." },
        ]
      }
      if (args.type === "aws:apigatewayv2/domainName:DomainName") {
        extra.domainNameConfiguration = { targetDomainName: "d-1.execute-api.amazonaws.com" }
      }
      if (args.type === "random:index/randomPassword:RandomPassword") {
        extra.result = `generated-${args.name}`
      }
      return { id: `${args.name}_id`, state: { ...args.inputs, ...extra } }
    },
    call(args) {
      calls.push({ token: args.token, inputs: args.inputs })
      if (args.token.includes("getZones")) return { results: state.zones }
      if (args.token.includes("getDnsRecords")) return { results: state.existingRecordId ? [{ id: state.existingRecordId }] : [] }
      return { json: "{}", zoneId: "Z1" }
    },
  }, "limetry-serverless", "test", false)

  pulumi.runtime.setAllConfig({
    "limetry-serverless:name": "lt",
    "limetry-serverless:cloudProvider": "aws",
    "limetry-serverless:databaseProvider": "neon",
    "limetry-serverless:databaseUrl": "postgres://neon.example/db",
    "limetry-serverless:apiDomain": "api.example.com",
    "limetry-serverless:dnsProvider": "cloudflare",
    "limetry-serverless:jwtSecret": "configured-jwt-secret",
    "cloudflare:apiToken": "cf-token",
  }, ["limetry-serverless:databaseUrl", "limetry-serverless:jwtSecret", "cloudflare:apiToken"])
})

describe("serverless stack program", () => {
  it("wires config, secrets, provider and Cloudflare DNS into stack outputs", async () => {
    const stack = await import("./index.js")
    expect(stack.cloudProvider).toBe("aws")
    expect(stack.dnsProvider).toBe("cloudflare")
    expect(stack.databaseMode).toBe("neon")
    expect(await value(stack.apiUrl)).toBe("https://api.example.com")
    expect(await value(stack.databaseUrl)).toBe("postgres://neon.example/db")
    expect(await value(stack.databaseConnection)).toBe("postgres://neon.example/db")
    expect(stack.apiImageReference).toBe("lambda-bundle")
    await value(stack.apiDnsRecords)
    for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))

    // Unset secrets are generated; configured ones are used as-is.
    const passwords = created.filter((r) => r.type === "random:index/randomPassword:RandomPassword").map((r) => r.name)
    expect(passwords).toEqual(expect.arrayContaining(["lt-bearerToken", "lt-decisionHmacSecret"]))
    expect(passwords).not.toContain("lt-jwtSecret")

    const dnsRecords = created.filter((r) => r.type === "cloudflare:index/dnsRecord:DnsRecord")
    expect(dnsRecords.map((r) => r.inputs.name)).toEqual(expect.arrayContaining(["_v.api.example.com", "api.example.com"]))
    expect(dnsRecords.every((r) => r.inputs.zoneId === "cf-zone")).toBe(true)
    expect(calls.some((call) => call.token.includes("getZones"))).toBe(true)
  })
})

describe("Cloudflare helpers", () => {
  it("resolves zones by id or by name", async () => {
    const { resolveCloudflareZoneId } = await import("./cloudflare.js")
    expect(await value(resolveCloudflareZoneId("example.com", "explicit"))).toBe("explicit")
    expect(await value(resolveCloudflareZoneId("example.com"))).toBe("cf-zone")

  })

  it("creates deduplicated DNS records and imports existing ones", async () => {
    const { createCloudflareDnsRecords } = await import("./cloudflare.js")
    state.existingRecordId = undefined
    const names = await value(createCloudflareDnsRecords("t", "zone-1", [
      { content: "target.example.net", name: "HTTPS://WWW.Example.com./", type: "CNAME" },
      { content: "target.example.net", name: "www.example.com", type: "CNAME" },
      { content: "v=1", name: "www.example.com", type: "TXT", ttl: 60 },
    ]))
    expect(names).toEqual(["www.example.com", "www.example.com"])
  })

  it("requires a Cloudflare API token", async () => {
    const { assertCloudflareAuth } = await import("./cloudflare.js")
    expect(() => assertCloudflareAuth()).not.toThrow()
    pulumi.runtime.setConfig("cloudflare:apiToken", "")
    expect(() => assertCloudflareAuth()).toThrow(/cloudflare:apiToken/)
  })
})
