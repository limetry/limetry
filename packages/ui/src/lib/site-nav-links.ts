/**
 * Canonical primary marketing nav destinations shared by Limetry hosts.
 *
 * OSS paths stay relative on limetry.org and become absolute on sibling
 * surfaces (MCP, API landing, Cloud) so the header chrome matches everywhere.
 */

import { isAbsoluteHttpHref, isLimetryFamilyHref } from "./link-href.js"

/**
 * One top-level site navigation destination.
 */
export type SiteNavLink = {
  href: string
  label: string
  /**
   * When true, open in a new tab (third-party origins only).
   */
  external?: boolean
}

/**
 * Inputs for {@link buildSiteNavLinks}.
 */
export type BuildSiteNavLinksInput = {
  /**
   * Authoritative OSS marketing origin (`https://limetry.org` or local `:3800`).
   */
  ossWebOrigin: string
  /**
   * Evaluate API origin used for the API nav item.
   */
  apiOrigin: string
  /**
   * When true, OSS destinations use path-only hrefs (caller is the OSS site).
   */
  ossLinksRelative?: boolean
}

/**
 * Trims a trailing slash from an origin or URL.
 *
 * @param value - Origin or absolute URL.
 * @returns Value without a trailing `/`.
 */
function trimOrigin(value: string): string {
  return value.trim().replace(/\/$/, "")
}

/**
 * Builds an OSS marketing href (relative on the OSS site, absolute elsewhere).
 *
 * @param path - Absolute path beginning with `/`.
 * @param input - Nav build inputs.
 * @returns Href and whether it should open externally.
 */
function ossHref(
  path: string,
  input: BuildSiteNavLinksInput,
): Pick<SiteNavLink, "href" | "external"> {
  if (input.ossLinksRelative) {
    return { href: path }
  }
  const href = `${trimOrigin(input.ossWebOrigin)}${path}`
  return {
    href,
    ...(isLimetryFamilyHref(href) ? {} : { external: true }),
  }
}

/**
 * Builds the shared Home / API / Blog / Community / Docs / Examples nav list.
 *
 * @param input - Origins for the current frontend surface.
 * @returns Ordered top-level nav destinations.
 */
export function buildSiteNavLinks(input: BuildSiteNavLinksInput): SiteNavLink[] {
  const api = trimOrigin(input.apiOrigin)
  const apiExternal = isAbsoluteHttpHref(api) && !isLimetryFamilyHref(api)

  return [
    { label: "Home", ...ossHref("/", input) },
    {
      href: api,
      label: "API",
      ...(apiExternal ? { external: true } : {}),
    },
    { label: "Blog", ...ossHref("/blog", input) },
    { label: "Community", ...ossHref("/community", input) },
    { label: "Docs", ...ossHref("/docs/introduction", input) },
    { label: "Examples", ...ossHref("/examples", input) },
  ]
}
