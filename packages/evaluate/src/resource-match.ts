/**
 * Resource matching for policy allow, block, and approval patterns.
 */

/**
 * Matches a resource string against a policy pattern, character for character.
 *
 * A wildcard matches the prefix before the first wildcard. This is the raw
 * comparison. Policy rules use {@link isResourceAllowed} and
 * {@link isResourceRestricted}, which also compare the other ways a resource
 * can be read.
 *
 * @param resource - Concrete resource identifier.
 * @param pattern - Pattern, optionally containing `*`.
 * @returns Whether the resource matches.
 */
export function matchesResourcePattern(resource: string, pattern: string): boolean {
  const wildcardIndex = pattern.indexOf("*")
  if (wildcardIndex >= 0) {
    return resource.startsWith(pattern.slice(0, wildcardIndex))
  }
  return resource === pattern
}

/**
 * Most rounds of percent-decoding applied to one resource.
 */
const MAX_DECODE_ROUNDS = 5

/**
 * Scheme, authority, and the rest of a resource identifier.
 */
const RESOURCE_PARTS = /^([a-z][a-z0-9+.-]*:)?(\/\/[^/\\?#]*)?([\s\S]*)$/i

/**
 * Decodes percent-escapes, leaving malformed ones as they are.
 *
 * @param text - Text to decode.
 * @returns Decoded text.
 */
function percentDecode(text: string): string {
  let current = text
  for (let round = 0; round < MAX_DECODE_ROUNDS; round += 1) {
    const next = current.replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
      try {
        return decodeURIComponent(escapes)
      } catch {
        return escapes
      }
    })
    if (next === current) {
      break
    }
    current = next
  }
  return current
}

/**
 * Resolves `.` and `..` segments and repeated slashes. A backslash counts as a
 * slash, and `%2e` counts as a dot, as they do in a URL parser.
 *
 * @param path - Path to resolve.
 * @returns Path that never climbs above its root.
 */
function resolveDotSegments(path: string): string {
  const segments = path.replace(/\\/g, "/").replace(/%2e/gi, ".").split("/")
  const resolved: string[] = []
  for (const segment of segments) {
    if (segment === "..") {
      resolved.pop()
    } else if (segment !== "" && segment !== ".") {
      resolved.push(segment)
    }
  }
  const root = segments.length > 1 && segments[0] === "" ? "/" : ""
  const endsInDirectory = resolved.length > 0 && ["", ".", ".."].includes(segments.at(-1) ?? "")
  return `${root}${resolved.join("/")}${endsInDirectory ? "/" : ""}`
}

/**
 * Reduces a `remote/refspec` path to `remote/branch`, using the destination of
 * the refspec: `origin/+HEAD:refs/heads/main` becomes `origin/main`.
 *
 * @param path - Path of a `git:` resource.
 * @returns Path with a short branch name.
 */
function shortGitRef(path: string): string {
  const slash = path.indexOf("/")
  if (slash < 0) {
    return path
  }
  const refspec = path.slice(slash + 1)
  const destination = refspec.slice(refspec.lastIndexOf(":") + 1).replace(/^\+/, "")
  return `${path.slice(0, slash)}/${destination.replace(/^(?:refs\/)?heads\//, "")}`
}

/**
 * Rewrites a resource to the target it resolves to.
 *
 * @param resource - Resource identifier.
 * @param decode - Whether to percent-decode the path first.
 * @returns Canonical resource.
 */
function canonicalResource(resource: string, decode: boolean): string {
  const [, scheme = "", authority = "", rest = ""] = RESOURCE_PARTS.exec(resource) ?? []
  // Only a URL has a query. In a file path, `?` and `#` are ordinary characters.
  const queryIndex = authority === "" ? -1 : rest.search(/[?#]/)
  const rawPath = queryIndex < 0 ? rest : rest.slice(0, queryIndex)
  const query = queryIndex < 0 ? "" : rest.slice(queryIndex)
  const path = resolveDotSegments(decode ? percentDecode(rawPath) : rawPath)
  const isGitRef = scheme.toLowerCase() === "git:" && authority === ""
  return `${scheme}${authority}${isGitRef ? shortGitRef(path) : path}${query}`
}

/**
 * Lists the ways a system could read a resource: as written, with its path
 * resolved, and with its path percent-decoded and resolved.
 *
 * @param resource - Resource identifier.
 * @returns Distinct readings, starting with the resource as written.
 */
function resourceReadings(resource: string): string[] {
  return [...new Set([resource, canonicalResource(resource, false), canonicalResource(resource, true)])]
}

/**
 * Removes differences that look the same to a person: case, whitespace,
 * invisible characters, and compatibility forms such as full-width letters.
 *
 * @param text - Text to fold.
 * @returns Folded text.
 */
function foldLookalikes(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "")
}

/**
 * Names the target of a resource, so spellings of one target share a key.
 *
 * @param resource - Resource identifier.
 * @returns Key for grouping by target.
 */
export function resourceKey(resource: string): string {
  return foldLookalikes(canonicalResource(resource, true))
}

/**
 * Checks a resource against an allow pattern.
 *
 * Every reading of the resource must match, so a path that starts inside an
 * allowed folder and climbs out of it is not allowed.
 *
 * @param resource - Resource identifier.
 * @param pattern - Allow pattern.
 * @returns Whether the pattern allows the resource.
 */
export function isResourceAllowed(resource: string, pattern: string): boolean {
  if (!matchesResourcePattern(resource, pattern)) {
    return false
  }
  const wildcardIndex = pattern.indexOf("*")
  if (wildcardIndex < 0) {
    return true
  }
  const prefix = pattern.slice(0, wildcardIndex)
  // Only a whole-folder prefix can be resolved: `/work/.*` must stay `/work/.`.
  const prefixes = prefix.endsWith("/") ? [prefix, canonicalResource(prefix, false)] : [prefix]
  return resourceReadings(resource).every((reading) =>
    prefixes.some((candidate) => reading.startsWith(candidate)))
}

/**
 * Checks a resource against a block or approval pattern.
 *
 * One matching reading is enough, and lookalike spellings match too, so
 * rewriting a resource does not avoid the rule.
 *
 * @param resource - Resource identifier.
 * @param pattern - Block or approval pattern.
 * @returns Whether the pattern restricts the resource.
 */
export function isResourceRestricted(resource: string, pattern: string): boolean {
  const foldedPattern = foldLookalikes(pattern)
  return resourceReadings(resource).some((reading) =>
    matchesResourcePattern(reading, pattern)
    || matchesResourcePattern(foldLookalikes(reading), foldedPattern))
}
