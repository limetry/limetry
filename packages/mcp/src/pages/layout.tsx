/**
 * Shared HTML document shell for Limetry MCP pages.
 *
 * @packageDocumentation
 */

import type { Child, FC } from "hono/jsx"

import { brandStyles } from "./styles.js"

export type DocumentShellProps = {
  title: string
  children: Child
  description?: string
}

/**
 * Full HTML document with Limetry brand styles.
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
      <style>{brandStyles}</style>
    </head>
    <body>{children}</body>
  </html>
)
