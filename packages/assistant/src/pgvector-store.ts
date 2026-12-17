/**
 * Optional Postgres pgvector retrieval for the Ask Limetry assistant.
 *
 * Uses RAG-style vector search over ingested chunks; falls back gracefully when
 * the extension or table is missing.
 */

import { Pool } from "pg"

import { bedrockRegion } from "./bedrock-converse.js"
import {
  bedrockTitanEmbedding,
  localHashEmbedding,
  openAiEmbedding,
} from "./embeddings.js"
import type { AssistantEnv } from "./env.js"
import type { AssistantChunk, AssistantSource } from "./types.js"

/**
 * Embeds a query with the best available provider.
 *
 * @param env - Assistant env.
 * @param text - Query text.
 * @returns Embedding vector.
 */
async function embedQuery(env: AssistantEnv, text: string): Promise<number[]> {
  if (env.OPENAI_API_KEY) {
    return openAiEmbedding(text, env.OPENAI_API_KEY, undefined, env)
  }
  if (env.LIMETRY_BEDROCK_EMBED_MODEL_ID) {
    return bedrockTitanEmbedding(
      text,
      env.LIMETRY_BEDROCK_EMBED_MODEL_ID,
      bedrockRegion(env),
      env,
    )
  }
  return localHashEmbedding(text)
}

/**
 * Ensures pgvector extension + limetry_assistant_chunks table exist.
 *
 * @param pool - Postgres pool.
 */
export async function ensureAssistantSchema(pool: Pool): Promise<void> {
  await pool.query("CREATE EXTENSION IF NOT EXISTS vector")
  await pool.query(`
    CREATE TABLE IF NOT EXISTS limetry_assistant_chunks (
      id text PRIMARY KEY,
      title text NOT NULL,
      source_path text NOT NULL,
      section text,
      body text NOT NULL,
      embedding vector(256)
    )
  `)
}

/**
 * Upserts corpus chunks into Postgres (local 256-d embeddings by default).
 *
 * @param pool - Postgres pool.
 * @param chunks - Corpus chunks.
 */
export async function upsertAssistantChunks(pool: Pool, chunks: AssistantChunk[]): Promise<void> {
  await ensureAssistantSchema(pool)
  for (const chunk of chunks) {
    const embedding = chunk.embedding ?? localHashEmbedding(chunk.text)
    const literal = `[${embedding.join(",")}]`
    await pool.query(
      `INSERT INTO limetry_assistant_chunks (id, title, source_path, section, body, embedding)
       VALUES ($1, $2, $3, $4, $5, $6::vector)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         source_path = EXCLUDED.source_path,
         section = EXCLUDED.section,
         body = EXCLUDED.body,
         embedding = EXCLUDED.embedding`,
      [chunk.id, chunk.title, chunk.sourcePath, chunk.section ?? null, chunk.text, literal],
    )
  }
}

/**
 * Throws when stored vectors and the query embedding differ in size, because a
 * cosine search across mismatched dimensions is meaningless.
 *
 * @param storedDim - Dimension of stored vectors (0 when the table is empty).
 * @param queryDim - Dimension of the query embedding.
 */
export function assertEmbeddingDimensions(storedDim: number, queryDim: number): void {
  if (storedDim > 0 && storedDim !== queryDim) {
    throw new Error(
      `pgvector embedding dimension mismatch: stored ${storedDim}, query ${queryDim}. ` +
        "Ingest and query with the same embedder.",
    )
  }
}

/**
 * Similarity search via pgvector (`<=>` cosine distance).
 *
 * @param env - Assistant env with DATABASE_URL.
 * @param query - User question.
 * @returns Ranked sources.
 */
export async function retrievePgvector(
  env: AssistantEnv,
  query: string,
): Promise<AssistantSource[]> {
  const pool = new Pool({ connectionString: env.DATABASE_URL })
  try {
    await ensureAssistantSchema(pool)
    const embedding = await embedQuery(env, query)
    // Local hash embeddings are 256-d; OpenAI/Bedrock dims differ. A mismatch
    // throws so retrieveSources falls back to the memory corpus.
    const dimCheck = await pool.query<{ dim: number }>(
      `SELECT COALESCE(vector_dims(embedding), 0)::int AS dim
       FROM limetry_assistant_chunks
       LIMIT 1`,
    )
    const storedDim = dimCheck.rows[0]?.dim ?? 0
    assertEmbeddingDimensions(storedDim, embedding.length)
    const literal = `[${embedding.join(",")}]`
    const result = await pool.query<{
      id: string
      title: string
      source_path: string
      section: string | null
      body: string
      score: number
    }>(
      `SELECT id, title, source_path, section, body,
              1 - (embedding <=> $1::vector) AS score
       FROM limetry_assistant_chunks
       ORDER BY embedding <=> $1::vector
       LIMIT 6`,
      [literal],
    )
    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      sourcePath: row.source_path,
      section: row.section ?? undefined,
      snippet: row.body.slice(0, 500),
      score: Number(row.score) || 0,
    }))
  } finally {
    await pool.end()
  }
}
