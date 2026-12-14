/**
 * Accessibility statement for the Limetry website.
 */

import type { Metadata } from "next"
import Link from "next/link"

import { IconAccent } from "@/components/brand"
import { Footer } from "@/components/footer"
import { SiteHeader } from "@/components/site-header"
import { documentTitle } from "@/lib/document-title"
import { siteUrls } from "@/lib/site-urls"

/**
 * Accessibility page SEO metadata.
 */
export const metadata: Metadata = {
  title: documentTitle("Accessibility"),
  description: "How the Limetry website is built to be usable, where it falls short, and how to report a barrier.",
}

/**
 * Renders the Accessibility statement page.
 *
 * @returns Page layout.
 */
export default function AccessibilityPage(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="relative flex-1 overflow-hidden py-16 sm:py-24">
        <IconAccent className="top-16 -right-40 size-110 rotate-12 opacity-[0.05]" />
        <article className="relative mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">Legal</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
            Accessibility
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">Last updated: December 14, 2026</p>

          <div className="
            prose-neutral
            dark:prose-invert
            prose mt-10 max-w-none
            prose-headings:font-bold
            prose-p:text-muted-foreground
            prose-li:text-muted-foreground
          ">
            <h2>Our goal</h2>
            <p>
              We want limetry.com and its documentation to be usable by everyone, including people
              who use a keyboard, a screen reader, zoom, or reduced motion. We aim to meet the Web
              Content Accessibility Guidelines (WCAG) 2.2 at level AA. This is our own goal. The
              site has not had an independent accessibility audit.
            </p>

            <h2>What we do</h2>
            <ul>
              <li>
                <strong>Structure:</strong> pages use headings and landmarks, and links and buttons
                are real links and buttons.
              </li>
              <li>
                <strong>Images:</strong> blog and documentation images carry text descriptions, and
                decorative graphics are hidden from screen readers.
              </li>
              <li>
                <strong>Themes:</strong> the site has light and dark themes, and the choice is
                remembered between visits.
              </li>
              <li>
                <strong>Motion:</strong> the Ask Limetry panel opens without animation when your
                device asks for reduced motion.
              </li>
            </ul>

            <h2>Known gaps</h2>
            <ul>
              <li>
                The animated terminal demos on the home page play on a timer and do not yet pause
                for reduced motion.
              </li>
              <li>
                Architecture diagrams in the documentation may need a fuller written description.
                Ask and we will send one.
              </li>
              <li>
                The site has been checked by our own reviews only, so some barriers may not have
                been found yet.
              </li>
            </ul>

            <h2>Report a barrier</h2>
            <p>
              If something on the site is hard to use with your setup, tell us the page, what you
              were trying to do, and the browser or assistive technology you use. Please use the{" "}
              <Link href={siteUrls.contactUrl} className="text-primary underline hover:no-underline">
                contact form
              </Link>
              , or open an issue on{" "}
              <Link href={siteUrls.github} className="text-primary underline hover:no-underline">
                GitHub
              </Link>
              . We will reply and send the content in another format while we fix the page.
            </p>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  )
}
