import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: [
        "src/create-server.ts",
        "src/create-http-app.ts",
        "src/limetry-client.ts",
        "src/lambda.ts",
        "src/preflight.ts",
        "src/schemas.ts",
        "src/oauth/**/*.ts",
        "src/pages/**/*.{ts,tsx}",
      ],
      exclude: [
        "src/**/*.test.ts",
        "src/index.ts",
        "src/http-server.ts",
        "src/pages/playground-script.ts",
        "src/pages/styles.ts",
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 60,
      },
    },
  },
})
