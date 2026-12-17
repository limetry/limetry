import * as pulumi from "@pulumi/pulumi"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const bundle = vi.hoisted(() => ({ exists: true, execFileSync: vi.fn() }))

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  execFileSync: bundle.execFileSync,
}))

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>()
  return {
    ...actual,
    existsSync: (path: string) => (String(path).endsWith("lambda-bundle/lambda.js") ? bundle.exists : actual.existsSync(path)),
  }
})

import { buildServerlessConfig } from "../config"
import { createAwsProvider } from "./aws"
import { createAzureProvider } from "./azure"
import { createGcpProvider } from "./gcp"
import { createServerlessProvider } from "./index"
import { createNeonDatabase } from "./neon"
import type { ServerlessDnsRecord, ServerlessProviderArgs } from "./types"

type Created = { type: string; name: string; inputs: Record<string, unknown> }
let created: Created[] = []

/** Extra output state per resource type, mimicking what the cloud would return. */
function outputsFor(type: string, name: string, inputs: Record<string, unknown>): Record<string, unknown> {
  switch (type) {
    case "aws:acm/certificate:Certificate":
      return {
        arn: `arn:${name}`,
        domainValidationOptions: [
          { resourceRecordName: "_v.api.example.com.", resourceRecordType: "CNAME", resourceRecordValue: "_x.acm." },
          { resourceRecordName: "_v.api.example.com.", resourceRecordType: "CNAME", resourceRecordValue: "_x.acm." },
          { resourceRecordName: "_t.api.example.com.", resourceRecordType: "TXT", resourceRecordValue: "txt" },
        ],
      }
    case "aws:apigatewayv2/domainName:DomainName":
      return {
        domainNameConfiguration: {
          ...(inputs.domainNameConfiguration as object),
          targetDomainName: "d-123.execute-api.us-west-2.amazonaws.com",
        },
      }
    case "aws:apigatewayv2/api:Api":
      return { apiEndpoint: "https://abc.execute-api.amazonaws.com", executionArn: "arn:exec" }
    case "aws:lambda/function:Function":
      return { invokeArn: "arn:invoke" }
    case "aws:rds/cluster:Cluster":
      return { endpoint: "cluster.rds.amazonaws.com" }
    case "gcp:cloudrun/domainMapping:DomainMapping":
      return {
        statuses: [
          { resourceRecords: [{ name: "api.example.com", rrdata: "1.2.3.4", type: "A" }, { name: "api", rrdata: "1.2.3.5", type: "A" }] },
          { resourceRecords: [{ name: "api.example.com.", rrdata: "ghs.googlehosted.com.", type: "WEIRD" }] },
          {},
        ],
      }
    case "gcp:cloudrunv2/service:Service":
      return { uri: "https://svc.run.app" }
    case "gcp:sql/databaseInstance:DatabaseInstance":
      return { connectionName: "proj:region:db", publicIpAddress: "10.0.0.1" }
    case "azure-native:containerregistry:Registry":
      return { loginServer: "reg.azurecr.io" }
    case "azure-native:app:ContainerApp":
      return { customDomainVerificationId: "verify-123", latestRevisionFqdn: "app.azurecontainerapps.io" }
    case "azure:postgresql/flexibleServer:FlexibleServer":
      return { fqdn: "pg.postgres.database.azure.com" }
    case "docker-build:index:Image":
      return { ref: "registry/image@sha256:abc" }
    default:
      return {}
  }
}

beforeAll(async () => {
  await pulumi.runtime.setMocks({
    newResource(args) {
      created.push({ type: args.type, name: args.name, inputs: args.inputs })
      return { id: `${args.name}_id`, state: { ...args.inputs, ...outputsFor(args.type, args.name, args.inputs) } }
    },
    call(args) {
      return {
        accessToken: "gcp-token",
        id: "vpc-1",
        ids: ["subnet-1", "subnet-2"],
        json: "{}",
        managedZones: [{ dnsName: "example.com.", name: "example-zone" }],
        name: "example.com",
        passwords: [{ value: "registry-secret" }],
        project: "gcp-project",
        token: args.token,
        username: "registry-user",
        zoneId: "Z123",
      }
    },
  }, "limetry-cloud", "test", false)
})

beforeEach(() => {
  created = []
  bundle.exists = true
  bundle.execFileSync.mockReset()
})

function value<T>(output: pulumi.Input<T> | undefined): Promise<pulumi.Unwrap<T>> {
  return new Promise((resolve) => pulumi.output(output as pulumi.Input<T>).apply((resolved) => resolve(resolved)))
}

/** Waits for Pulumi to finish registering resources created inside apply callbacks. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

function types(): string[] {
  return created.map((resource) => resource.type)
}

function args(config: Parameters<typeof buildServerlessConfig>[0], extra: Partial<ServerlessProviderArgs> = {}): ServerlessProviderArgs {
  return {
    config: buildServerlessConfig(config),
    environment: { LIMETRY_BEARER_TOKEN: "token" },
    name: "lt",
    repoRoot: "/repo",
    secrets: {
      bearerToken: "b",
      databasePassword: "pw",
      decisionHmacSecret: "h",
      jwtSecret: "j",
      neonApiKey: "neon-key",
    },
    ...extra,
  }
}

describe("createNeonDatabase", () => {
  it("uses a configured database URL, creates a Neon project, or fails without credentials", async () => {
    const configured = createNeonDatabase(args({}, { secrets: { ...args({}).secrets, databaseUrl: "postgres://configured" } }))
    expect(await value(configured.connectionString)).toBe("postgres://configured")

    const managed = createNeonDatabase(args({}))
    expect(await value(managed.connectionString)).toBe("postgresql://stub/neondb")

    expect(() => createNeonDatabase(args({}, { secrets: { ...args({}).secrets, neonApiKey: undefined } }))).toThrow(/requires neonApiKey/)
  })
})

describe("createAwsProvider", () => {
  it("deploys a Lambda behind API Gateway with SQLite and no domain", async () => {
    const result = createServerlessProvider(createAwsProvider, args({ cloudProvider: "aws", databaseProvider: "sqlite" }))
    expect(bundle.execFileSync).toHaveBeenCalledWith(process.execPath, ["/repo/packages/server/scripts/build-lambda-bundle.mjs"], expect.anything())
    expect(await value(result.apiUrl)).toBe("https://abc.execute-api.amazonaws.com")
    expect(result.managedDatabaseConnection).toBeUndefined()
    expect(await value(result.apiDnsRecords)).toEqual([])
    await settle()
    expect(types()).toContain("aws:lambda/function:Function")
    expect(types()).not.toContain("aws:acm/certificate:Certificate")
  })

  it("fails when the Lambda bundle is missing", () => {
    bundle.exists = false
    expect(() => createAwsProvider(args({ cloudProvider: "aws" }))).toThrow(/Lambda bundle was not created/)
  })

  it("creates Aurora in the VPC and Route 53 records for a native DNS domain", async () => {
    const result = createAwsProvider(args({
      cloudProvider: "aws",
      databaseProvider: "rds",
      apiDomain: "api.example.com",
      dnsProvider: "native",
    }))
    expect(await value(result.apiUrl)).toBe("https://api.example.com")
    expect(await value(result.managedDatabaseConnection)).toBe("postgresql://limetry:pw@cluster.rds.amazonaws.com:5432/limetry")
    const records = await value(result.apiDnsRecords) as ServerlessDnsRecord[]
    expect(records.map((r) => r.type)).toEqual(["CNAME", "TXT", "CNAME"])
    await settle()
    expect(types()).toEqual(expect.arrayContaining([
      "aws:rds/cluster:Cluster",
      "aws:ec2/securityGroup:SecurityGroup",
      "aws:acm/certificateValidation:CertificateValidation",
      "aws:apigatewayv2/domainName:DomainName",
      "aws:apigatewayv2/apiMapping:ApiMapping",
      "aws:route53/record:Record",
    ]))
  })

  it("uses an explicit hosted zone id", async () => {
    createAwsProvider(args({ cloudProvider: "aws", apiDomain: "api.example.com", apiHostedZoneId: "Z0EXPLICIT" }))
    await settle()
    const record = created.find((r) => r.type === "aws:route53/record:Record")
    expect(record?.inputs.zoneId).toBe("Z0EXPLICIT")
  })

  it("delegates DNS to Cloudflare when configured", async () => {
    const createDnsRecords = vi.fn((_prefix: string, records: pulumi.Input<ServerlessDnsRecord[]>) =>
      pulumi.output(records).apply((list) => list.map((r) => String(r.name))))
    createAwsProvider(args({ cloudProvider: "aws", apiDomain: "api.example.com", dnsProvider: "cloudflare" }, { createDnsRecords }))
    await settle()
    expect(createDnsRecords.mock.calls.map((call) => call[0])).toEqual(["validation", "traffic"])
  })

  it("returns validation records only for unvalidated manual DNS", async () => {
    const manual = createAwsProvider(args({ cloudProvider: "aws", apiDomain: "api.example.com", manageDns: false }))
    expect((await value(manual.apiDnsRecords) as ServerlessDnsRecord[]).length).toBe(2)
    await settle()
    expect(types()).not.toContain("aws:apigatewayv2/domainName:DomainName")

    created = []
    createAwsProvider(args({ cloudProvider: "aws", apiDomain: "api.example.com", manageDns: false, manualDnsValidated: true }))
    await settle()
    expect(types()).toContain("aws:apigatewayv2/domainName:DomainName")
  })
})

describe("createGcpProvider", () => {
  it("builds an image, deploys Cloud Run and grouped Cloud DNS records", async () => {
    const result = createGcpProvider(args({ cloudProvider: "gcp", apiDomain: "api.example.com", dnsProvider: "native" }))
    expect(await value(result.apiUrl)).toBe("https://api.example.com")
    expect(await value(result.apiImageReference)).toBe("registry/image@sha256:abc")
    const records = await value(result.apiDnsRecords) as ServerlessDnsRecord[]
    expect(records.map((r) => r.type)).toEqual(["A", "A", "CNAME"])
    expect(await value(result.managedDatabaseConnection)).toBe("postgresql://stub/neondb")
    await settle()
    const recordSets = created.filter((r) => r.type === "gcp:dns/recordSet:RecordSet")
    expect(recordSets.map((r) => r.inputs.name)).toEqual(["api.example.com.", "api.", "api.example.com."])
    expect(recordSets[0]!.inputs.managedZone).toBe("example-zone")
    expect(types()).toContain("gcp:artifactregistry/repository:Repository")
  })

  it("uses an existing image repository, SQLite and service URL without a domain", async () => {
    const result = createGcpProvider(args({ cloudProvider: "gcp", databaseProvider: "sqlite", apiImageRepository: "gcr.io/x/api" }))
    expect(await value(result.apiUrl)).toBe("https://svc.run.app")
    expect(result.apiDnsRecords).toBeUndefined()
    await settle()
    expect(types()).not.toContain("gcp:artifactregistry/repository:Repository")
  })

  it("hands domain records to Cloudflare", async () => {
    const createDnsRecords = vi.fn(() => pulumi.output([] as string[]))
    createGcpProvider(args({ cloudProvider: "gcp", apiDomain: "api.example.com", dnsProvider: "cloudflare" }, { createDnsRecords }))
    expect(createDnsRecords).toHaveBeenCalledWith("domain", expect.anything())
  })
})

describe("createAzureProvider", () => {
  it("deploys a Container App with a registry, managed cert and Azure DNS", async () => {
    const result = createAzureProvider(args({ cloudProvider: "azure", apiDomain: "api.example.com", dnsProvider: "native" }))
    expect(await value(result.apiUrl)).toBe("https://api.example.com")
    const records = await value(result.apiDnsRecords) as ServerlessDnsRecord[]
    expect(records).toEqual([
      { content: "app.azurecontainerapps.io", name: "api.example.com", type: "CNAME" },
      { content: "verify-123", name: "asuid.api.example.com", type: "TXT" },
    ])
    await settle()
    expect(created.find((r) => r.type === "azure:dns/cNameRecord:CNameRecord")?.inputs.name).toBe("api")
    expect(created.find((r) => r.type === "azure:dns/txtRecord:TxtRecord")?.inputs.name).toBe("asuid.api")
    expect(types()).toContain("azure-native:containerregistry:Registry")
  })

  it("serves from the revision FQDN and supports a public Postgres flexible server", async () => {
    // buildServerlessConfig only allows rds on AWS, so build the Azure config by hand.
    const config = {
      ...buildServerlessConfig({ cloudProvider: "aws", databaseProvider: "rds", allowPublicDatabase: true, apiImageRepository: "ghcr.io/x/api" }),
      cloudProvider: "azure" as const,
    }
    const result = createAzureProvider({ ...args({ cloudProvider: "azure" }), config })
    expect(await value(result.apiUrl)).toBe("https://app.azurecontainerapps.io")
    expect(await value(result.managedDatabaseConnection)).toContain("pg.postgres.database.azure.com")
  })

  it("requires allowPublicDatabase for managed Postgres", () => {
    const config = { ...buildServerlessConfig({ cloudProvider: "aws", databaseProvider: "rds" }), cloudProvider: "azure" as const }
    expect(() => createAzureProvider({ ...args({ cloudProvider: "azure" }), config })).toThrow(/allowPublicDatabase=true/)
  })

  it("hands domain records to Cloudflare", () => {
    const createDnsRecords = vi.fn(() => pulumi.output([] as string[]))
    createAzureProvider(args({ cloudProvider: "azure", apiDomain: "api.example.com", dnsProvider: "cloudflare", databaseProvider: "sqlite" }, { createDnsRecords }))
    expect(createDnsRecords).toHaveBeenCalledWith("domain", expect.anything())
  })
})
