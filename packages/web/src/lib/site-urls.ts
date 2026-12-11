/**
 * Client-safe public site and product URLs for the limetry.org marketing site.
 *
 * `NEXT_PUBLIC_*` must be read as static `process.env.NEXT_PUBLIC_*` property
 * accesses so Next can inline them into the client bundle.
 */

import { LIMETRY_CLOUD_ORIGINS } from "@limetry/sdk"

import {
  CANONICAL_ORIGINS,
  type ResolvedOrigin,
  resolveWebOrigins,
  trimOrigin,
} from "./public-origins"

/**
 * Removes a trailing slash from a URL string.
 *
 * @param value - URL or origin.
 * @returns Value without trailing `/`.
 */
function trimTrailingSlash(value: string): string {
  return value.replace(/\/$/, "")
}

/**
 * Returns true when a URL hostname is loopback.
 *
 * @param value - Absolute URL string.
 * @returns Whether the host is localhost / 127.0.0.1 / ::1.
 */
function isLoopbackOrigin(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase()
    return host === "localhost"
      || host === "127.0.0.1"
      || host === "::1"
      || host === "[::1]"
  } catch {
    return false
  }
}

/**
 * Picks env, canonical production, or local origin for client bundles.
 *
 * Dynamic `process.env[key]` lookups must not be used — Next will not inline them.
 * Loopback env values are ignored outside development so static/prod builds cannot
 * bake `http://localhost:…` from a local `.env` into the client bundle.
 *
 * @param envValue - Static `process.env.NEXT_PUBLIC_*` value.
 * @param canonical - Production canonical origin.
 * @returns Absolute origin without trailing slash.
 */
function clientSafeOrigin(envValue: string | undefined, canonical: string): string {
  if (envValue && envValue.trim().length > 0) {
    const trimmed = trimTrailingSlash(trimOrigin(envValue))
    if (process.env.NODE_ENV !== "development" && isLoopbackOrigin(trimmed)) {
      return trimTrailingSlash(canonical)
    }
    return trimmed
  }
  return trimTrailingSlash(canonical)
}

/**
 * Client-inlined public URLs for limetry.org.
 */
export const siteUrls = {
  web: clientSafeOrigin(
    process.env.NEXT_PUBLIC_WEB_URL,
    CANONICAL_ORIGINS.web,
  ),
  app: clientSafeOrigin(
    process.env.NEXT_PUBLIC_APP_URL,
    CANONICAL_ORIGINS.app,
  ),
  api: clientSafeOrigin(
    process.env.NEXT_PUBLIC_API_URL,
    CANONICAL_ORIGINS.ossApi,
  ),
  cloudWeb: clientSafeOrigin(
    process.env.NEXT_PUBLIC_CLOUD_WEB_URL
      ?? (process.env.NODE_ENV === "development" ? "http://localhost:3812" : undefined),
    LIMETRY_CLOUD_ORIGINS.web,
  ),
  github: trimTrailingSlash(process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/limetry/limetry"),
  discord: trimTrailingSlash(process.env.NEXT_PUBLIC_DISCORD_URL || "https://discord.gg/VxUWz7cZP"),
  /**
   * Prefer same-origin `/contact` on limetry.org. Absolute overrides remain supported
   * via `NEXT_PUBLIC_CONTACT_FORM_URL` for cross-product deep links.
   */
  contactUrl: (() => {
    const configured = process.env.NEXT_PUBLIC_CONTACT_FORM_URL?.trim()
    if (configured && configured.length > 0) {
      if (configured.startsWith("/")) {
        return configured
      }
      return clientSafeOrigin(configured, "https://limetry.org/contact")
    }
    return "/contact"
  })(),
} as const

/**
 * Cloud marketing URL with `?theme=` so limetry.org → limetry.com keeps dark/light.
 *
 * @param path - Optional path under the Cloud web origin (e.g. `/pricing`).
 * @returns Absolute Cloud URL, theme-tagged in the browser.
 */
export function cloudHref(path: string = ""): string {
  const suffix = path === "" || path.startsWith("/") ? path : `/${path}`
  const absolute = `${siteUrls.cloudWeb}${suffix}`
  if (typeof window === "undefined") {
    return absolute
  }
  try {
    const theme = window.localStorage.getItem("limetry-theme")
    if (theme !== "light" && theme !== "dark" && theme !== "system") {
      return absolute
    }
    const url = new URL(absolute)
    url.searchParams.set("theme", theme)
    return url.toString()
  } catch {
    return absolute
  }
}

/**
 * Mouse modifiers that should keep the browser's default link behavior
 * (new tab, new window, download, etc.).
 */
type CloudNavigateClickEvent = {
  altKey: boolean
  button: number
  ctrlKey: boolean
  defaultPrevented: boolean
  metaKey: boolean
  preventDefault: () => void
  shiftKey: boolean
}

/**
 * Theme handoff for Cloud CTAs without breaking cmd/ctrl-click.
 *
 * Plain primary clicks apply `?theme=` via {@link cloudHref} then navigate.
 * Modifier and non-primary clicks leave the rendered `href` alone so the
 * browser can open a new tab the same way Start free does on Cloud web.
 *
 * @param event - Anchor click event.
 * @param path - Optional path under the Cloud web origin.
 */
export function onCloudNavigateClick(event: CloudNavigateClickEvent, path: string = ""): void {
  if (
    event.defaultPrevented
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
    || event.button !== 0
  ) {
    return
  }
  event.preventDefault()
  window.location.assign(cloudHref(path))
}

export { isExternalHref } from "@limetry/ui/link-href"

/**
 * Server/preflight origin resolution (full `process.env` object is fine here).
 *
 * @returns Resolved web, app, and API origins.
 */
export function serverOrigins(): {
  api: ResolvedOrigin
  app: ResolvedOrigin
  web: ResolvedOrigin
  } {
  return resolveWebOrigins()
}

/**
 * Joins a path onto the configured GitHub repository URL.
 *
 * @param path - Repo-relative path (with or without leading `/`).
 * @returns Absolute GitHub URL.
 */
export function githubPath(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`
  return `${siteUrls.github}${normalized}`
}

