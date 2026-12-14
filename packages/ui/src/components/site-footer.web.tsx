import type { JSX } from "react"

import { cn } from "../lib/cn"
import { isExternalHref } from "../lib/link-href"
import type { SiteFooterLink, SiteFooterProps } from "./site-footer.types"

export type { SiteFooterLink, SiteFooterLinks } from "./site-footer.types"
export type { SiteFooterProps } from "./site-footer.types"

function FooterAnchor({
  link,
  LinkComponent,
}: {
  link: SiteFooterLink
  LinkComponent: SiteFooterProps["LinkComponent"]
}): JSX.Element {
  const external = link.external === true || isExternalHref(link.href)
  return (
    <LinkComponent
      href={link.href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="text-muted-foreground hover:text-foreground text-sm transition-colors"
    >
      {link.label}
    </LinkComponent>
  )
}

/** Shared DOM footer used by OSS and Cloud marketing hosts. */
export function SiteFooter({
  links,
  brand,
  LinkComponent,
  version,
  contactHref,
  discordHref,
  className,
}: SiteFooterProps): JSX.Element {
  return (
    <footer
      className={cn(
        // Explicit light/dark fills — NativeWind bakes `bg-card` to white on Expo web.
        "border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950",
        className,
      )}
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div className="min-w-0">
            <LinkComponent href="/" className="inline-flex items-center" ariaCurrent={undefined}>
              {brand}
            </LinkComponent>
            <p className="text-muted-foreground mt-3 text-sm/relaxed">{links.blurb}</p>
            {contactHref || discordHref ? (
              <div className="mt-4 flex flex-col gap-2">
                {contactHref ? (
                  <LinkComponent
                    href={contactHref}
                    className="
                      text-muted-foreground
                      hover:text-foreground
                      text-sm transition-colors
                    "
                  >
                    Contact
                  </LinkComponent>
                ) : null}
                {discordHref ? (
                  <LinkComponent
                    href={discordHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="
                      text-muted-foreground
                      hover:text-foreground
                      text-sm transition-colors
                    "
                  >
                    Discord
                  </LinkComponent>
                ) : null}
              </div>
            ) : null}
          </div>
          <FooterColumn title="Product" links={links.product} LinkComponent={LinkComponent} />
          <FooterColumn title="Docs" links={links.docs} LinkComponent={LinkComponent} />
          <FooterColumn title="Open Source" links={links.opensource} LinkComponent={LinkComponent} />
        </div>
        <div className="
          border-border mt-10 flex flex-col items-center justify-between gap-4 border-t pt-8
          sm:flex-row
        ">
          <p className="text-muted-foreground text-sm">Copyright © {new Date().getFullYear()} Limetry</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <FooterAnchor link={links.legal.privacy} LinkComponent={LinkComponent} />
            <FooterAnchor link={links.legal.terms} LinkComponent={LinkComponent} />
            <FooterAnchor link={links.legal.accessibility} LinkComponent={LinkComponent} />
            {version ? (
              <span
                className="text-muted-foreground text-sm"
                suppressHydrationWarning
                title="App version"
              >
                {version.startsWith("v") ? version : `v${version}`}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterColumn({
  title,
  links,
  LinkComponent,
}: {
  title: string
  links: SiteFooterLink[]
  LinkComponent: SiteFooterProps["LinkComponent"]
}): JSX.Element {
  return (
    <div>
      <h3 className="text-foreground text-sm font-semibold">{title}</h3>
      <ul className="mt-4 space-y-2">
        {links.map((link) => (
          <li key={`${link.label}-${link.href}`}>
            <FooterAnchor link={link} LinkComponent={LinkComponent} />
          </li>
        ))}
      </ul>
    </div>
  )
}
