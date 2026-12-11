import { describe, expect, it } from "vitest"

import { assertEmbeddingDimensions } from "./pgvector-store.js"

describe("pgvector dimension check", () => {
  it("throws when stored and query dimensions differ", () => {
    expect(() => assertEmbeddingDimensions(256, 1536)).toThrow(/dimension mismatch/)
  })

  it("passes when dimensions match", () => {
    expect(() => assertEmbeddingDimensions(256, 256)).not.toThrow()
  })

  it("passes when the table is empty", () => {
    expect(() => assertEmbeddingDimensions(0, 1536)).not.toThrow()
  })
})
