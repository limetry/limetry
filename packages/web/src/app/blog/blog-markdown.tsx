/**
 * Markdown renderer for blog posts: GFM tables get a scrollable bordered frame, and images become
 * figures whose markdown title (`![alt](src "caption")`) is the caption.
 */

import type { ComponentPropsWithoutRef } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import type { BlogImage } from "./posts"

/**
 * Figure for a markdown image. The title attribute becomes a visible caption.
 *
 * @param props - Image props from react-markdown.
 * @returns A figure with lazy image and optional caption.
 */
function MarkdownFigure({ src, alt, title }: ComponentPropsWithoutRef<"img">): React.JSX.Element {
  return (
    <span className="my-8 block">
      {/* eslint-disable-next-line @next/next/no-img-element -- static export serves images unoptimized */}
      <img
        src={typeof src === "string" ? src : undefined}
        alt={alt ?? ""}
        loading="lazy"
        decoding="async"
        className="m-0! block h-auto w-full rounded-xl border border-border"
      />
      {title ? (
        <span className="mt-2 block text-sm/snug text-muted-foreground">{title}</span>
      ) : null}
    </span>
  )
}

/**
 * Wraps GFM tables so wide comparison grids scroll instead of overflowing the column.
 *
 * @param props - Table props from react-markdown.
 * @returns Scrollable, bordered table.
 */
function MarkdownTable({ children }: ComponentPropsWithoutRef<"table">): React.JSX.Element {
  return (
    <div className="not-prose my-6 overflow-x-auto rounded-xl border border-border" tabIndex={0}>
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  )
}

const components: Components = {
  img: MarkdownFigure,
  table: MarkdownTable,
  th: ({ children }) => (
    <th className="
      border-b border-border bg-muted/60 px-3 py-2 align-top font-semibold text-foreground
    ">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border/60 px-3 py-2 align-top text-muted-foreground">{children}</td>
  ),
}

/**
 * Renders one post body.
 *
 * @param props - Markdown source.
 * @returns Rendered markdown.
 */
export function BlogMarkdown({ content }: { content: string }): React.JSX.Element {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  )
}

/**
 * Hero still with its license credit.
 *
 * @param props - Cover image metadata.
 * @returns Figure with credit line.
 */
export function BlogCover({ cover }: { cover: BlogImage }): React.JSX.Element {
  return (
    <figure className="mb-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- static export serves images unoptimized */}
      <img
        src={cover.src}
        alt={cover.alt}
        fetchPriority="high"
        className="aspect-video w-full rounded-2xl border border-border object-cover"
      />
      <figcaption className="mt-2 text-xs text-muted-foreground">
        {cover.creditUrl ? (
          <a href={cover.creditUrl} className="underline-offset-2 hover:underline" rel="noopener">
            {cover.credit}
          </a>
        ) : (
          cover.credit
        )}
      </figcaption>
    </figure>
  )
}
