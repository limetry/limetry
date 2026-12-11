/**
 * Vitest stub for `@pulumi/neon` so provider selection tests do not require a
 * built `packages/pulumi-neon` (excluded from the Yarn workspace; `bin/` is gitignored).
 */

export class Provider {
  constructor(_name: string, _args?: unknown, _opts?: unknown) {}
}

export class Project {
  connectionUriPooler = "postgresql://stub/neondb"

  constructor(_name: string, _args?: unknown, _opts?: unknown) {}
}
