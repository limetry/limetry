/**
 * Individual blog post route rendered from in-repo markdown content.
 */

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { Footer } from "@/components/footer"
import { SiteHeader } from "@/components/site-header"
import { BLOG_AUTHOR } from "@/lib/blog-author"
import { documentTitle } from "@/lib/document-title"
import { siteUrls } from "@/lib/site-urls"

import { BlogAuthorByline } from "../blog-author-byline"
import { BlogCover, BlogMarkdown } from "../blog-markdown"
import { BLOG_POSTS } from "../posts"

/**
 * Static paths for every in-repo blog slug.
 *
 * @returns Param objects for `generateStaticParams`.
 */
export async function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }))
}

/**
 * Per-post metadata from {@link BLOG_POSTS}.
 *
 * @param props - Route params promise with `slug`.
 * @returns Next.js metadata for the post.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = BLOG_POSTS.find((p) => p.slug === slug)
  if (!post) return { title: documentTitle("Post not found") }
  const images = post.cover ? [{ url: post.cover.src, alt: post.cover.alt }] : undefined
  return {
    title: documentTitle(post.title),
    description: post.description,
    authors: [{ name: BLOG_AUTHOR.name, url: BLOG_AUTHOR.bioUrl }],
    openGraph: {
      title: post.title,
      description: post.description,
      type: "article",
      authors: [BLOG_AUTHOR.bioUrl],
      images,
    },
    twitter: { card: post.cover ? "summary_large_image" : "summary", images },
  }
}

/**
 * Renders one blog post as markdown.
 *
 * @param props - Route params promise with `slug`.
 * @returns Post page, or triggers `notFound`.
 */
export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = BLOG_POSTS.find((p) => p.slug === slug)

  if (!post) {
    notFound()
    return null
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <Link
              href="/blog"
              className="
                inline-flex items-center gap-1.5 text-sm font-semibold text-primary
                transition-colors
                hover:text-primary/80
              "
            >
              ← Back to blog
            </Link>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="
                    rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs
                    font-semibold text-primary
                  "
                >
                  {tag}
                </span>
              ))}
              <span className="ml-auto text-xs text-muted-foreground">{post.readTime}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{post.date}</p>
            <BlogAuthorByline />
          </div>

          {post.cover ? <BlogCover cover={post.cover} /> : null}

          <article className="
            prose max-w-none
            prose-headings:tracking-tight
            prose-h1:text-3xl
            prose-h2:border-b prose-h2:border-border prose-h2:pb-2
            prose-a:text-primary
          ">
            <BlogMarkdown content={post.content} />
          </article>

          <div className="mt-12 rounded-2xl border border-primary/30 bg-primary/5 p-6 text-center">
            <h3 className="text-lg font-bold text-foreground">Run Limetry on your own stack</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Self-host the open source evaluation server, wire evaluate into your agents, and keep
              privacy-safe audit under your control.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/docs/quick-start"
                className="
                  inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm
                  font-semibold whitespace-nowrap text-primary-foreground shadow-md transition-all
                  hover:bg-primary/90
                "
              >
                Quick start
              </Link>
              <Link
                href={siteUrls.github}
                className="
                  inline-flex items-center justify-center rounded-xl border border-border
                  bg-background px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-foreground
                  transition-all
                  hover:border-primary/40
                "
              >
                View on GitHub
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
