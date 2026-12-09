/**
 * Shared HTML document shell for Limetry MCP pages.
 *
 * @packageDocumentation
 */

import type { Child, FC } from "hono/jsx"

import { brandStyles } from "./styles.js"

const GEIST_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800;900&family=Geist+Mono:wght@400;500&display=swap"

export type DocumentShellProps = {
  title: string
  children: Child
  description?: string
}

/**
 * Full HTML document with Limetry brand styles.
 *
 * Brand CSS is injected with `dangerouslySetInnerHTML` so Hono does not HTML-escape
 * quotes inside `@import` / `content: ""` (which would break fonts and icon bars).
 */
export const DocumentShell: FC<DocumentShellProps> = ({
  title,
  children,
  description = "Limetry MCP — agent action governance over Model Context Protocol.",
}) => (
  <html lang="en" class="dark">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="description" content={description} />
      <title>{title}</title>
      <link rel="icon" href="https://limetry.org/favicon.ico" />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
      <link rel="stylesheet" href={GEIST_STYLESHEET} />
      <style dangerouslySetInnerHTML={{ __html: brandStyles }} />
    </head>
    <body>{children}</body>
  </html>
)
