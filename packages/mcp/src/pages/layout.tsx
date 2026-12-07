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
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="description" content={description} />
      <title>{title}</title>
      <style>{brandStyles}</style>
    </head>
    <body>{children}</body>
  </html>
)

export type SiteHeaderProps = {
  mcpPath: string
  docsUrl: string
}

/**
 * Top navigation for the MCP landing surfaces.
 */
export const SiteHeader: FC<SiteHeaderProps> = ({ mcpPath, docsUrl }) => (
  <header class="topbar">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true">L</span>
      <span>Limetry MCP</span>
    </a>
    <nav class="nav">
      <a href="#connect">Connect</a>
      <a href="#playground">Playground</a>
      <a href={mcpPath}>Endpoint</a>
      <a href={docsUrl} rel="noreferrer" target="_blank">Docs</a>
    </nav>
  </header>
)
