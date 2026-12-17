#!/usr/bin/env node

import { execFileSync } from "node:child_process"

const args = process.argv.slice(2)
const stackName = args[0]

if (!stackName || stackName.startsWith("-")) {
  console.error("Usage: yarn init:stack <stack-name> [cloud-provider] [location]")
  process.exit(1)
}

const defaultLocations = {
  aws: "us-west-2",
  gcp: "us-central1",
  azure: "westus2",
}
const cloudProvider = args[1] ?? "aws"

if (!Object.hasOwn(defaultLocations, cloudProvider)) {
  console.error(`Unsupported cloud provider "${cloudProvider}"`)
  process.exit(1)
}

const location = args[2] ?? defaultLocations[cloudProvider]

function runPulumi(pulumiArgs) {
  execFileSync("pulumi", pulumiArgs, {
    cwd: process.cwd(),
    stdio: "inherit",
  })
}

runPulumi(["stack", "init", stackName])

const config = [
  ["cloudProvider", cloudProvider],
  ["databaseProvider", "sqlite"],
  ["dnsProvider", "native"],
  ["location", location],
  ["manageDns", "false"],
  ["maxInstances", "1"],
  ["minInstances", "0"],
]

if (cloudProvider === "aws") {
  runPulumi(["config", "set", "aws:region", location])
}

for (const [key, value] of config) {
  runPulumi(["config", "set", key, value])
}

console.log("")
console.log(`Initialized ${stackName} with cloudProvider=${cloudProvider} and location=${location}`)
console.log("Set apiDomain, apiDomainZone, DNS, and database secrets before deploying.")
