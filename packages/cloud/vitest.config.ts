import path from "node:path"
import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      "@pulumi/neon": path.join(root, "src/providers/__mocks__/pulumi-neon.ts"),
    },
  },
  test: {
    environment: "node",
  },
})
