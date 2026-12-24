/**
 * Conservative SQL statement classification heuristics for action gating.
 */

/**
 * Coarse SQL statement class used to select a Limetry `action_type`.
 */
export type SqlClass = "read" | "write" | "ddl" | "unknown"

/**
 * Leading keywords that can start a read query.
 */
const READ_PREFIXES = new Set(["select", "with", "show", "explain", "values", "table"])

/**
 * Leading keywords classified as DDL (schema / privilege) statements.
 *
 * `do` runs arbitrary procedural code, so it is gated as strictly as DDL.
 */
const DDL_PREFIXES = new Set([
  "create",
  "alter",
  "drop",
  "truncate",
  "rename",
  "comment",
  "grant",
  "revoke",
  "do",
])

/**
 * Leading keywords classified as write / DML statements.
 */
const WRITE_PREFIXES = new Set([
  "insert",
  "update",
  "delete",
  "merge",
  "upsert",
  "copy",
  "call",
])

/**
 * Keywords that make a statement a write even when it starts like a read:
 * data-modifying CTEs, `SELECT INTO`, and `EXPLAIN ANALYZE` of a write.
 */
const NESTED_WRITE_KEYWORDS = new Set([
  "insert",
  "update",
  "delete",
  "merge",
  "into",
])

/**
 * Finds the end of a quoted token, treating a doubled quote as an escape.
 *
 * @param sql - Full SQL text.
 * @param start - Index of the opening quote.
 * @param quote - Quote character.
 * @param backslashEscapes - Whether `\\` escapes the next character (`E''` strings).
 * @returns Index just past the closing quote, or the text length when unterminated.
 */
function endOfQuoted(
  sql: string,
  start: number,
  quote: string,
  backslashEscapes: boolean,
): number {
  let index = start + 1
  while (index < sql.length) {
    if (backslashEscapes && sql[index] === "\\") {
      index += 2
    } else if (sql[index] !== quote) {
      index += 1
    } else if (sql[index + 1] === quote) {
      index += 2
    } else {
      return index + 1
    }
  }
  return sql.length
}

/**
 * Finds the end of a block comment. Postgres block comments nest.
 *
 * @param sql - Full SQL text.
 * @param start - Index of the opening delimiter.
 * @returns Index just past the comment, or the text length when unterminated.
 */
function endOfBlockComment(sql: string, start: number): number {
  let depth = 1
  let index = start + 2
  while (index < sql.length && depth > 0) {
    if (sql.startsWith("/*", index)) {
      depth += 1
      index += 2
    } else if (sql.startsWith("*/", index)) {
      depth -= 1
      index += 2
    } else {
      index += 1
    }
  }
  return index
}

/**
 * Splits SQL into statements, each reduced to its lowercase bare words.
 *
 * Comments, string literals, dollar-quoted bodies, and quoted identifiers are
 * skipped, so keywords inside them are ignored.
 *
 * @param sql - Raw SQL text.
 * @returns Bare words per non-empty statement.
 */
function statementWords(sql: string): string[][] {
  const statements: string[][] = []
  let words: string[] = []
  let hasContent = false
  let index = 0

  const finishStatement = (): void => {
    if (hasContent) {
      statements.push(words)
    }
    words = []
    hasContent = false
  }

  while (index < sql.length) {
    const char = sql[index] ?? ""
    if (/\s/.test(char)) {
      index += 1
      continue
    }
    if (sql.startsWith("--", index)) {
      while (index < sql.length && sql[index] !== "\n" && sql[index] !== "\r") {
        index += 1
      }
      continue
    }
    if (sql.startsWith("/*", index)) {
      index = endOfBlockComment(sql, index)
      continue
    }
    if (char === ";") {
      finishStatement()
      index += 1
      continue
    }

    hasContent = true
    if (char === "'" || char === "\"") {
      index = endOfQuoted(sql, index, char, false)
      continue
    }
    const dollarTag = /^\$(?:[a-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$/i.exec(sql.slice(index, index + 80))?.[0]
    if (dollarTag) {
      const end = sql.indexOf(dollarTag, index + dollarTag.length)
      index = end < 0 ? sql.length : end + dollarTag.length
      continue
    }
    // `$` may continue an identifier, so consume it here rather than as a quote.
    let end = index
    while (end < sql.length && /[\w$\u0080-\uffff]/.test(sql[end] ?? "")) {
      end += 1
    }
    if (end === index) {
      index += 1
      continue
    }
    const word = sql.slice(index, end).toLowerCase()
    if (word === "e" && sql[end] === "'") {
      index = endOfQuoted(sql, end, "'", true)
      continue
    }
    words.push(word)
    index = end
  }
  finishStatement()
  return statements
}

/**
 * Counts the statements in SQL text, ignoring comments and empty statements.
 *
 * @param sql - Raw SQL text.
 * @returns Number of non-empty statements.
 */
export function countSqlStatements(sql: string): number {
  return statementWords(sql).length
}

/**
 * Classifies the bare words of one statement.
 *
 * @param words - Lowercase bare words.
 * @returns Statement class.
 */
function classifyWords(words: string[]): SqlClass {
  const first = words[0] ?? ""
  if (DDL_PREFIXES.has(first)) {
    return "ddl"
  }
  if (WRITE_PREFIXES.has(first)) {
    return "write"
  }
  if (!READ_PREFIXES.has(first)) {
    return "unknown"
  }
  if (first === "explain") {
    // EXPLAIN ANALYZE runs its target, which can also be CREATE TABLE AS,
    // REFRESH, DECLARE, or a prepared EXECUTE.
    if (words.includes("create")) {
      return "ddl"
    }
    if (["execute", "refresh", "declare"].some((word) => words.includes(word))) {
      return "write"
    }
  }
  return words.some((word) => NESTED_WRITE_KEYWORDS.has(word)) ? "write" : "read"
}

/**
 * Classify SQL text with a conservative keyword heuristic.
 * Not a full parser: anything not clearly a read is gated as a write or DDL,
 * so a read that uses a write keyword (such as `FOR UPDATE`) is over-gated.
 *
 * Text with several statements takes the strictest class among them. A read can
 * still call a function with side effects, which is why {@link SqlActionGate}
 * also runs reads in a read-only transaction.
 *
 * @param sql - Raw SQL text to classify.
 * @returns `"read"`, `"write"`, `"ddl"`, or `"unknown"` (empty / unrecognized).
 */
export function classifySql(sql: string): SqlClass {
  const classes = statementWords(sql).map(classifyWords)
  for (const strictest of ["ddl", "write", "unknown"] as const) {
    if (classes.includes(strictest)) {
      return strictest
    }
  }
  return classes.length > 0 ? "read" : "unknown"
}

/**
 * Map a SQL class onto Limetry action_type values.
 *
 * Unknown classes map to `sql.write` so they remain gated.
 *
 * @param sqlClass - Classification from {@link classifySql}.
 * @returns `sql.read`, `sql.ddl`, or `sql.write`.
 */
export function actionTypeForSqlClass(sqlClass: SqlClass): string {
  if (sqlClass === "read") {
    return "sql.read"
  }
  if (sqlClass === "ddl") {
    return "sql.ddl"
  }
  return "sql.write"
}
