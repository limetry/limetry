/**
 * Hono/JSX marketing chrome mirroring limetry.org SiteHeader / SiteFooter.
 *
 * React NativeWind components in `@limetry/ui` cannot run under `hono/jsx`, so
 * this module re-implements the same layout using shared nav/footer link
 * builders and shared CSS from `@limetry/ui`.
 *
 * @packageDocumentation
 */

import { AppFooterVersion } from "@limetry/sdk"
import { buildSiteFooterLinks, type SiteFooterLink } from "@limetry/ui/site-footer-links"
import { buildSiteNavLinks } from "@limetry/ui/site-nav-links"
import type { FC } from "hono/jsx"

import { mcpMarketingOrigins } from "./origins.js"

/**
 * Brand wordmark matching `@limetry/ui` Logo (icon + gradient text).
 */
export const BrandMark: FC<{ href?: string }> = ({
  href = mcpMarketingOrigins.ossWeb,
}) => (
  <a class="brand" href={href}>
    <img
      class="brand-icon"
      src={mcpMarketingOrigins.iconSrc}
      alt=""
      aria-hidden="true"
      width={32}
      height={32}
    />
    <span class="brand-wordmark">Limetry</span>
  </a>
)

function linkAttrs(link: SiteFooterLink | { href: string; external?: boolean }) {
  return link.external
    ? { href: link.href, target: "_blank", rel: "noopener noreferrer" }
    : { href: link.href }
}

const MOBILE_NAV_ID = "limetry-mobile-nav"

/**
 * Sticky site header matching limetry.org primary nav + Cloud CTA.
 *
 * Mobile drawer is a sibling of the sticky header (not nested in it) so
 * `position: fixed` is not trapped by the header `backdrop-filter` containing block.
 */
export const MarketingHeader: FC = () => {
  const items = buildSiteNavLinks({
    ossWebOrigin: mcpMarketingOrigins.ossWeb,
    apiOrigin: mcpMarketingOrigins.api,
    ossLinksRelative: false,
  })

  return (
    <div class="site-header-shell">
      <header class="site-header">
        <div class="site-header-inner">
          <BrandMark />
          <nav class="site-nav" aria-label="Primary">
            {items.map((item) => (
              <a key={`${item.label}-${item.href}`} {...linkAttrs(item)}>
                {item.label}
              </a>
            ))}
          </nav>
          <div class="header-actions">
            <a
              class="header-ghost"
              href={mcpMarketingOrigins.github}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg class="header-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span>GitHub</span>
            </a>
            <a class="header-cloud" href={mcpMarketingOrigins.cloudWeb}>
              Cloud →
            </a>
            <button
              type="button"
              class="mobile-nav-toggle"
              popovertarget={MOBILE_NAV_ID}
              aria-label="Toggle navigation"
              aria-controls={MOBILE_NAV_ID}
            >
              <svg
                class="mobile-nav-icon mobile-nav-icon-menu"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
              <svg
                class="mobile-nav-icon mobile-nav-icon-close"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <nav id={MOBILE_NAV_ID} popover="auto" class="mobile-nav-panel" aria-label="Primary mobile">
        {items.map((item) => (
          <a key={`mobile-${item.label}-${item.href}`} {...linkAttrs(item)}>
            {item.label}
          </a>
        ))}
        <a
          class="mobile-nav-github"
          href={mcpMarketingOrigins.github}
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        <a class="mobile-nav-cloud" href={mcpMarketingOrigins.cloudWeb}>
          Cloud →
        </a>
      </nav>
    </div>
  )
}

const FooterColumn: FC<{ title: string; links: SiteFooterLink[] }> = ({
  title,
  links,
}) => (
  <div class="footer-col">
    <h3>{title}</h3>
    <ul>
      {links.map((link) => (
        <li key={`${link.label}-${link.href}`}>
          <a {...linkAttrs(link)}>{link.label}</a>
        </li>
      ))}
    </ul>
  </div>
)

/**
 * Site footer matching limetry.org columns, blurb, and legal bar.
 */
export const MarketingFooter: FC = () => {
  const links = buildSiteFooterLinks({
    ossWebOrigin: mcpMarketingOrigins.ossWeb,
    cloudAppOrigin: mcpMarketingOrigins.cloudApp,
    openApiHref: `${mcpMarketingOrigins.api}/openapi`,
    githubUrl: mcpMarketingOrigins.github,
    includeCloudLink: true,
    ossLinksRelative: false,
  })
  const version = AppFooterVersion()
  const contactHref = `${mcpMarketingOrigins.ossWeb}/contact`

  return (
    <footer class="site-footer">
      <div class="site-footer-inner">
        <div class="footer-grid">
          <div>
            <BrandMark href={mcpMarketingOrigins.ossWeb} />
            <p class="footer-blurb">{links.blurb}</p>
            <div class="footer-meta-links">
              <a href={contactHref}>Contact</a>
              <a
                href={mcpMarketingOrigins.discord}
                target="_blank"
                rel="noopener noreferrer"
              >
                Discord
              </a>
            </div>
          </div>
          <FooterColumn title="Product" links={links.product} />
          <FooterColumn title="Docs" links={links.docs} />
          <FooterColumn title="Open Source" links={links.opensource} />
        </div>
        <div class="footer-bar">
          <p>Copyright © {new Date().getFullYear()} Limetry</p>
          <div class="footer-legal">
            <a {...linkAttrs(links.legal.privacy)}>{links.legal.privacy.label}</a>
            <a {...linkAttrs(links.legal.terms)}>{links.legal.terms.label}</a>
            <a {...linkAttrs(links.legal.accessibility)}>{links.legal.accessibility.label}</a>
            {version ? (
              <span title="App version">
                {version.startsWith("v") ? version : `v${version}`}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </footer>
  )
}
