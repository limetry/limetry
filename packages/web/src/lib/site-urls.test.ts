import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { isExternalHref, onCloudNavigateClick } from "./site-urls"

describe("siteUrls client-safe env reads", () => {
  it("uses static NEXT_PUBLIC_* property accesses so Next can inline client URLs", async () => {
    const source = await import("node:fs").then((fs) =>
      fs.readFileSync(new URL("./site-urls.ts", import.meta.url), "utf8"),
    )
    assert.match(source, /process\.env\.NEXT_PUBLIC_APP_URL/)
    assert.match(source, /process\.env\.NEXT_PUBLIC_WEB_URL/)
    assert.match(source, /process\.env\.NEXT_PUBLIC_API_URL/)
    assert.match(source, /process\.env\.NEXT_PUBLIC_CLOUD_WEB_URL/)
    assert.doesNotMatch(source, /firstEnvUrl\(\s*process\.env\s*,/)
    assert.doesNotMatch(
      source,
      /app:\s*clientSafeOrigin\(\s*firstEnvUrl/,
    )
  })
})

describe("isExternalHref", () => {
  it("keeps Limetry and localhost links in the current window", () => {
    assert.equal(isExternalHref("https://limetry.org/docs"), false)
    assert.equal(isExternalHref("https://api.limetry.com/openapi"), false)
    assert.equal(isExternalHref("https://app.limetry.com/connect"), false)
    assert.equal(isExternalHref("http://localhost:3830/connect"), false)
    assert.equal(isExternalHref("/docs/quick-start"), false)
  })

  it("identifies unrelated HTTP links as external", () => {
    assert.equal(isExternalHref("https://github.com/limetry/limetry"), true)
    assert.equal(isExternalHref("https://discord.gg/VxUWz7cZP"), true)
  })
})

describe("onCloudNavigateClick", () => {
  it("leaves modifier clicks alone so the browser can open a new tab", () => {
    let prevented = false
    let assigned: string | undefined
    const previousWindow = globalThis.window
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: () => null,
        },
        location: {
          assign: (url: string) => {
            assigned = url
          },
        },
      },
    })

    try {
      onCloudNavigateClick({
        altKey: false,
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: true,
        preventDefault: () => {
          prevented = true
        },
        shiftKey: false,
      })

      assert.equal(prevented, false)
      assert.equal(assigned, undefined)
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: previousWindow,
      })
    }
  })

  it("intercepts plain primary clicks for theme handoff", () => {
    let prevented = false
    let assigned: string | undefined
    const previousWindow = globalThis.window
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: () => "dark",
        },
        location: {
          assign: (url: string) => {
            assigned = url
          },
        },
      },
    })

    try {
      onCloudNavigateClick({
        altKey: false,
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: false,
        preventDefault: () => {
          prevented = true
        },
        shiftKey: false,
      })

      assert.equal(prevented, true)
      assert.match(String(assigned), /theme=dark/)
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: previousWindow,
      })
    }
  })
})
