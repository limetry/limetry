import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, it } from "node:test"

import { BLOG_POSTS } from "../app/blog/posts"

interface ManifestEntry {
  slug: string
  role: "cover" | "inline"
  file: string
  source: string
  sourceUrl: string
  license: string
  alt: string
  credit: string
}

const webRoot = path.resolve(import.meta.dirname, "../..")
const manifest = JSON.parse(
  readFileSync(path.join(webRoot, "src/app/blog/media-manifest.json"), "utf8"),
) as ManifestEntry[]
const byFile = new Map(manifest.map((entry) => [entry.file, entry]))

/**
 * Markdown image targets served from /blog/.
 */
function inlineImages(markdown: string): Array<{ alt: string; src: string }> {
  return [...markdown.matchAll(/!\[([^\]]*)\]\((\/blog\/[^\s)]+)/g)].map((match) => ({
    alt: match[1],
    src: match[2],
  }))
}

describe("blog media", () => {
  it("lists every manifest file on disk under public/", () => {
    for (const entry of manifest) {
      assert.ok(existsSync(path.join(webRoot, "public", entry.file)), `${entry.file} is missing`)
      assert.ok(entry.file.startsWith(`/blog/${entry.slug}/`), `${entry.file} lives under its slug`)
    }
  })

  it("records a license, source URL and alt text for every asset", () => {
    for (const entry of manifest) {
      assert.ok(entry.license, `${entry.file} has a license`)
      assert.match(entry.sourceUrl, /^https:\/\//, `${entry.file} has a source URL`)
      assert.ok(entry.alt.length >= 10, `${entry.file} has descriptive alt text`)
    }
  })

  it("keeps Unsplash and Pexels out of the media set", () => {
    for (const entry of manifest) {
      assert.doesNotMatch(entry.sourceUrl, /unsplash|pexels/i, entry.file)
    }
  })

  it("gives every post its own cover and at least one inline figure", () => {
    const covers = new Set<string>()
    for (const post of BLOG_POSTS) {
      assert.ok(post.cover, `${post.slug} has a cover`)
      assert.ok(inlineImages(post.content).length > 0, `${post.slug} has an inline figure`)
      const source = byFile.get(post.cover.src)?.sourceUrl
      assert.ok(source && !covers.has(source), `${post.slug} cover photo is not reused`)
      covers.add(source)
    }
  })

  it("backs every post cover and inline image with a manifest entry", () => {
    for (const post of BLOG_POSTS) {
      if (post.cover) {
        const entry = byFile.get(post.cover.src)
        assert.ok(entry, `${post.slug} cover is in the manifest`)
        assert.equal(entry.role, "cover")
        assert.equal(post.cover.alt, entry.alt, `${post.slug} cover alt matches the manifest`)
        assert.equal(post.cover.credit, entry.credit, `${post.slug} cover credit matches the manifest`)
      }
      for (const image of inlineImages(post.content)) {
        assert.ok(byFile.has(image.src), `${post.slug} inline ${image.src} is in the manifest`)
        assert.ok(image.alt.length >= 10, `${post.slug} inline ${image.src} has alt text`)
      }
    }
  })
})
