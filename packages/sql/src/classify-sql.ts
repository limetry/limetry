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
 * `do` and `call` run procedural code that can change the schema, so they are
 * gated as strictly as DDL.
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
  "import",
  "reassign",
  "security",
  "do",
  "call",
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
])

/**
 * Keywords that make a statement a write even when it starts like a read:
 * data-modifying CTEs and `EXPLAIN ANALYZE` of a write.
 */
const NESTED_WRITE_KEYWORDS = new Set([
  "insert",
  "update",
  "delete",
  "merge",
])

/**
 * Functions that reach outside the database, or run SQL held in a string:
 * server files, large object import and export, other databases, and backends.
 * A read-only transaction does not stop them, so they are gated as DDL.
 */
const SERVER_ACCESS_FUNCTION = new RegExp(`^(?:${[
  "pg_read_file",
  "pg_read_binary_file",
  "pg_stat_file",
  "pg_ls_\\w+",
  "pg_file_\\w+",
  "pg_logdir_ls",
  "lo_import",
  "lo_export",
  "dblink\\w*",
  "query_to_xml\\w*",
  "pg_terminate_backend",
  "pg_cancel_backend",
  "pg_reload_conf",
].join("|")})$`)

/**
 * Marks a quoted identifier, so `"delete"` is not read as a keyword.
 */
const QUOTED = "\""

/**
 * Marks a `U&""` identifier, whose escapes can spell any name.
 */
const UNICODE_ESCAPED = "u&"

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
 * Finds a string segment that continues the one ending at `start`.
 *
 * @param sql - Full SQL text.
 * @param start - Index just past the previous segment.
 * @returns Index of the next opening quote, or -1 when the string is complete.
 */
function nextStringSegment(sql: string, start: number): number {
  let index = start
  let sawNewline = false
  while (index < sql.length) {
    const char = sql[index] ?? ""
    if (char === "\n" || char === "\r") {
      sawNewline = true
      index += 1
    } else if (/[ \t\f\v]/.test(char)) {
      index += 1
    } else if (sql.startsWith("--", index)) {
      while (index < sql.length && sql[index] !== "\n" && sql[index] !== "\r") {
        index += 1
      }
    } else {
      return char === "'" && sawNewline ? index : -1
    }
  }
  return -1
}

/**
 * Finds the end of an `E''` string, including segments continued on later lines.
 *
 * Postgres joins string segments separated by whitespace that contains a
 * newline, and backslash escapes keep applying in every segment.
 *
 * @param sql - Full SQL text.
 * @param start - Index of the opening quote.
 * @returns Index just past the last segment.
 */
function endOfEscapeString(sql: string, start: number): number {
  let end = endOfQuoted(sql, start, "'", true)
  for (;;) {
    const next = nextStringSegment(sql, end)
    if (next < 0) {
      return end
    }
    end = endOfQuoted(sql, next, "'", true)
  }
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
 * Opening tag of a dollar-quoted string.
 */
const DOLLAR_TAG = /\$(?:[a-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$/iy

/**
 * Splits SQL into statements, each reduced to its lowercase words.
 *
 * Comments, string literals, and dollar-quoted bodies are skipped, so keywords
 * inside them are ignored. Quoted identifiers keep a leading {@link QUOTED}.
 *
 * @param sql - Raw SQL text.
 * @returns Words per non-empty statement.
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
    // Only ASCII whitespace: Postgres reads other Unicode spaces as identifiers.
    if (/[ \t\n\r\f\v]/.test(char)) {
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
    if (char === "'") {
      index = endOfQuoted(sql, index, char, false)
      continue
    }
    if (char === "\"") {
      const end = endOfQuoted(sql, index, char, false)
      words.push(QUOTED + sql.slice(index + 1, end - 1).toLowerCase())
      if (/u&$/i.test(sql.slice(Math.max(0, index - 2), index))) {
        words.push(UNICODE_ESCAPED)
      }
      index = end
      continue
    }
    DOLLAR_TAG.lastIndex = index
    const dollarTag = DOLLAR_TAG.exec(sql)?.[0]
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
      index = endOfEscapeString(sql, end)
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
 * Checks whether a COPY statement names a server file or program.
 *
 * Only `STDIN` and `STDOUT` keep the data on the client connection.
 *
 * @param words - Lowercase words of a statement that starts with `copy`.
 * @returns Whether COPY reaches the database server's files or programs.
 */
function copiesToServer(words: string[]): boolean {
  const isClient = (word: string | undefined): boolean => word === "stdin" || word === "stdout"
  if (["select", "with", "values", "table", "insert", "update", "delete", "merge"].includes(words[1] ?? "")) {
    // COPY (query) can only write out, and `TO STDOUT` is not valid inside the query.
    return !words.some((word, index) => word === "to" && isClient(words[index + 1]))
  }
  const direction = words.findIndex((word) => word === "from" || word === "to")
  return !isClient(words[direction + 1])
}

/**
 * Classifies the words of one statement.
 *
 * @param words - Lowercase words.
 * @returns Statement class.
 */
function classifyWords(words: string[]): SqlClass {
  const first = words[0] ?? ""
  if (DDL_PREFIXES.has(first)
    || words.some((word) => SERVER_ACCESS_FUNCTION.test(word.replace(QUOTED, "")))
    || (first === "copy" && copiesToServer(words))) {
    return "ddl"
  }
  if (WRITE_PREFIXES.has(first)) {
    return "write"
  }
  if (!READ_PREFIXES.has(first) || words.includes(UNICODE_ESCAPED)) {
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
  if (words.some((word) => NESTED_WRITE_KEYWORDS.has(word))) {
    return "write"
  }
  // Without an INSERT or MERGE, INTO means SELECT INTO, which creates a table.
  return words.includes("into") ? "ddl" : "read"
}

/**
 * Classify SQL text with a conservative keyword heuristic.
 * Not a full parser: anything not clearly a read is gated as a write or DDL,
 * so a read that uses a write keyword (such as `FOR UPDATE`) is over-gated.
 * `COPY` with a server file or program, and functions that reach server files
 * or other databases, are gated as DDL.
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
