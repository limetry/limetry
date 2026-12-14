import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, it } from "node:test"

import { BLOG_AUTHOR } from "./blog-author"

const webRoot = path.resolve(import.meta.dirname, "../..")

describe("blog author", () => {
  it("serves the author photo from public/", () => {
    assert.ok(existsSync(path.join(webRoot, "public", BLOG_AUTHOR.photo)), BLOG_AUTHOR.photo)
  })

  it("links the bio over https", () => {
    assert.match(BLOG_AUTHOR.bioUrl, /^https:\/\//)
  })

  it("shows the byline on the post page", () => {
    const page = readFileSync(path.join(webRoot, "src/app/blog/[slug]/page.tsx"), "utf8")
    assert.match(page, /<BlogAuthorByline \/>/)
  })
})
