import { describe, expect, it } from "vitest"

import { buildSiteNavLinks } from "./site-nav-links"

describe("buildSiteNavLinks", () => {
  it("uses relative OSS paths on the OSS marketing site", () => {
    const links = buildSiteNavLinks({
      ossWebOrigin: "https://limetry.org",
      apiOrigin: "https://api.limetry.org",
      ossLinksRelative: true,
    })
    expect(links.map((l) => l.label)).toEqual([
      "Home",
      "API",
      "Blog",
      "Community",
      "Docs",
      "Examples",
    ])
    expect(links[0]?.href).toBe("/")
    expect(links.find((l) => l.label === "Blog")?.href).toBe("/blog")
    expect(links.find((l) => l.label === "Docs")?.href).toBe("/docs/introduction")
    expect(links.find((l) => l.label === "API")?.href).toBe("https://api.limetry.org")
  })

  it("points sibling surfaces at absolute OSS destinations", () => {
    const links = buildSiteNavLinks({
      ossWebOrigin: "https://limetry.org",
      apiOrigin: "https://api.limetry.org",
      ossLinksRelative: false,
    })
    expect(links.find((l) => l.label === "Home")?.href).toBe("https://limetry.org/")
    expect(links.find((l) => l.label === "Community")?.href).toBe(
      "https://limetry.org/community",
    )
    expect(links.find((l) => l.label === "Examples")?.href).toBe(
      "https://limetry.org/examples",
    )
  })
})
