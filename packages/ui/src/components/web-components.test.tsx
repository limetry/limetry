// @vitest-environment happy-dom
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { buildSiteFooterLinks } from "../lib/site-footer-links"
import { loadTurnstileSiteKey } from "../lib/turnstile-sitekey"
import { ContactForm } from "./contact-form.web"
import type { DrawerLinkProps, NavItem } from "./drawer-menu.types"
import { DrawerMenu } from "./drawer-menu.web"
import { ChartIcon, HomeIcon, KeyIcon, MenuIcon, RulesIcon, ShieldIcon, TerminalIcon, UserIcon, XIcon } from "./icons.web"
import { Logo } from "./logo.web"
import { SiteFooter } from "./site-footer.web"
import { SiteHeader } from "./site-header.web"
import { ThemeToggle } from "./theme-toggle.web"
import { TurnstileInvisibleMount, useInvisibleTurnstile } from "./turnstile.web"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

async function render(node: ReactNode): Promise<void> {
  await act(async () => {
    root.render(node)
  })
}

async function click(element: Element | null | undefined): Promise<void> {
  if (!element) throw new Error("element not found")
  await act(async () => {
    ;(element as HTMLElement).click()
  })
}

function Link({ href, children, className, onClick, target, rel, ariaCurrent }: DrawerLinkProps) {
  return (
    <a
      href={href}
      className={className}
      target={target}
      rel={rel}
      aria-current={ariaCurrent}
      onClick={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {children}
    </a>
  )
}

const items: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  {
    href: "/docs",
    label: "Docs",
    children: [
      { href: "/docs/install", label: "Install" },
      { href: "/docs/usage", label: "Usage" },
    ],
  },
  { href: "/pricing", label: "Pricing" },
  { href: "https://github.com/limetry/limetry", label: "GitHub" },
]

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (window as { turnstile?: unknown }).turnstile
  document.getElementById("cf-turnstile-script")?.remove()
})

describe("Logo", () => {
  it("renders wordmark, mark and product variants", async () => {
    await render(<Logo />)
    expect(container.textContent).toContain("Limetry")
    await render(<Logo variant="mark" label="L" />)
    expect(container.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("L")
    expect(container.textContent).toBe("")
    await render(<Logo variant="product" productSrc="/p.png" />)
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/p.png")
  })
})

describe("ThemeToggle and icons", () => {
  it("switches labels by theme and calls onToggle", async () => {
    const onToggle = vi.fn()
    await render(<ThemeToggle resolvedTheme="dark" onToggle={onToggle} />)
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Switch to light mode")
    await click(container.querySelector("button"))
    expect(onToggle).toHaveBeenCalled()
    await render(<ThemeToggle resolvedTheme="light" onToggle={onToggle} className="x" />)
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Switch to dark mode")
  })

  it("renders brand icons", async () => {
    await render(<><ShieldIcon className="a" /><KeyIcon /><RulesIcon /><ChartIcon /><UserIcon /><HomeIcon /><TerminalIcon /><MenuIcon /><XIcon /></>)
    expect(container.querySelectorAll("svg")).toHaveLength(9)
  })
})

describe("SiteFooter", () => {
  const links = buildSiteFooterLinks({
    ossWebOrigin: "https://limetry.org",
    cloudAppOrigin: "https://app.limetry.com",
    openApiHref: "https://api.limetry.com/openapi",
    githubUrl: "https://github.com/limetry/limetry",
    includeCloudLink: true,
  })

  it("renders link groups, contact links and version", async () => {
    await render(
      <SiteFooter
        links={links}
        brand={<span>Brand</span>}
        LinkComponent={Link}
        version="1.2.3"
        contactHref="/contact"
        discordHref="https://discord.gg/x"
      />,
    )
    const text = container.textContent ?? ""
    expect(text).toContain("Brand")
    expect(text).toContain("1.2.3")
    expect(container.querySelector('a[href="https://discord.gg/x"]')?.getAttribute("target")).toBe("_blank")
    expect(container.querySelector('a[href="/contact"]')).not.toBeNull()
  })

  it("omits optional sections", async () => {
    await render(<SiteFooter links={links} brand="B" LinkComponent={Link} />)
    expect(container.querySelector('a[href="/contact"]')).toBeNull()
  })
})

describe("DrawerMenu", () => {
  it("expands active branches, toggles children and closes on navigate", async () => {
    const onOpenChange = vi.fn()
    const scrollTo = vi.fn()
    vi.stubGlobal("scrollTo", scrollTo)
    await render(
      <DrawerMenu
        open
        onOpenChange={onOpenChange}
        items={items}
        pathname="/docs/install"
        LinkComponent={Link}
        renderIcon={(icon, active) => <i data-icon={icon} data-active={String(active)} />}
        footer={<span>Footer</span>}
        topOffset={80}
      />,
    )
    expect(container.textContent).toContain("Install")
    expect(container.textContent).toContain("Footer")
    expect(container.querySelector("[data-icon=home]")).not.toBeNull()
    expect(document.documentElement.style.overflowX).toBe("clip")
    expect(scrollTo).toHaveBeenCalledWith({ left: 0 })

    // Horizontal wheel is blocked, vertical wheel passes through.
    const horizontal = new WheelEvent("wheel", { deltaX: 50, deltaY: 1, cancelable: true })
    window.dispatchEvent(horizontal)
    expect(horizontal.defaultPrevented).toBe(true)
    const vertical = new WheelEvent("wheel", { deltaX: 0, deltaY: 50, cancelable: true })
    window.dispatchEvent(vertical)
    expect(vertical.defaultPrevented).toBe(false)

    await click(container.querySelector('a[href="/docs/usage"]'))
    expect(onOpenChange).toHaveBeenCalledWith(false)

    // Close restores page scroll styles.
    await render(<DrawerMenu open={false} onOpenChange={onOpenChange} items={items} pathname="/docs/install" LinkComponent={Link} />)
    expect(document.documentElement.style.overflowX).toBe("")
  })

  it("collapses and expands a branch that is not active", async () => {
    await render(<DrawerMenu open onOpenChange={vi.fn()} items={items} pathname="/pricing" LinkComponent={Link} />)
    expect(container.textContent).not.toContain("Install")
    await click(container.querySelector('button[aria-label="Expand Docs"]'))
    expect(container.textContent).toContain("Install")
    await click(container.querySelector('button[aria-label="Collapse Docs"]'))
    expect(container.textContent).not.toContain("Install")
  })
})

describe("SiteHeader", () => {
  it("highlights the active desktop item and toggles the mobile menu", async () => {
    const onNavigate = vi.fn()
    const onMenuOpenChange = vi.fn()
    await render(
      <SiteHeader
        brand="Brand"
        brandHref="/"
        items={items}
        pathname="/docs/usage"
        LinkComponent={Link}
        onNavigate={onNavigate}
        onMenuOpenChange={onMenuOpenChange}
        desktopActions={<span>Sign in</span>}
      />,
    )
    const nav = container.querySelector("header nav")!
    expect(nav.querySelector('a[href="/docs"]')?.getAttribute("aria-current")).toBe("page")
    expect(nav.querySelector('a[href="https://github.com/limetry/limetry"]')?.getAttribute("target")).toBe("_blank")
    expect(nav.querySelector('a[href="https://github.com/limetry/limetry"]')?.getAttribute("aria-current")).toBeNull()

    const toggle = container.querySelector('button[aria-label="Open navigation"]')
    await click(toggle)
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(true)
    expect(container.querySelector('button[aria-label="Close navigation"]')).not.toBeNull()

    await click(nav.querySelector('a[href="/pricing"]'))
    expect(onNavigate).toHaveBeenCalled()
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(false)
  })

  it("respects a controlled menu and hides on scroll down", async () => {
    let scrollY = 0
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY })
    await render(
      <SiteHeader
        brand="B"
        brandHref="/"
        items={items}
        pathname="/"
        LinkComponent={Link}
        showDesktopNav={false}
        scrollHide
      />,
    )
    expect(container.querySelector("header nav")).toBeNull()
    const header = container.querySelector("header")!

    scrollY = 200
    await act(async () => {
      window.dispatchEvent(new Event("scroll"))
    })
    expect(header.className).toContain("-translate-y-full")

    scrollY = 100
    await act(async () => {
      window.dispatchEvent(new Event("scroll"))
    })
    expect(header.className).not.toContain("-translate-y-full")

    scrollY = 300
    await act(async () => {
      window.dispatchEvent(new Event("scroll"))
    })
    await render(
      <SiteHeader brand="B" brandHref="/" items={items} pathname="/" LinkComponent={Link} scrollHide menuOpen />,
    )
    expect(header.className).not.toContain("-translate-y-full")
  })
})

describe("loadTurnstileSiteKey", () => {
  it("prefers the baked key, then /turnstile.json", async () => {
    expect(await loadTurnstileSiteKey(" baked ")).toBe("baked")
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: " remote " })))
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ siteKey: 1 })))
      .mockRejectedValueOnce(new Error("offline"))
    vi.stubGlobal("fetch", fetchMock)
    expect(await loadTurnstileSiteKey(undefined)).toBe("remote")
    expect(await loadTurnstileSiteKey("")).toBe("")
    expect(await loadTurnstileSiteKey("")).toBe("")
    expect(await loadTurnstileSiteKey("")).toBe("")
  })
})

type FakeTurnstile = {
  render: ReturnType<typeof vi.fn>
  execute: ReturnType<typeof vi.fn>
  reset: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
  callbacks: Record<string, (token?: string) => void>
}

function installTurnstile(outcome: "token" | "error" | "expired" | "throw" = "token"): FakeTurnstile {
  const fake: FakeTurnstile = {
    callbacks: {},
    render: vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
      fake.callbacks = {
        callback: options.callback as (token?: string) => void,
        error: options["error-callback"] as () => void,
        expired: options["expired-callback"] as () => void,
      }
      return `widget-${fake.render.mock.calls.length}`
    }),
    reset: vi.fn(),
    remove: vi.fn(),
    execute: vi.fn(() => {
      if (outcome === "throw") throw new Error("execute broke")
      queueMicrotask(() => {
        if (outcome === "token") fake.callbacks.callback!("tok")
        if (outcome === "error") fake.callbacks.error!()
        if (outcome === "expired") fake.callbacks.expired!()
      })
    }),
  }
  ;(window as unknown as { turnstile: FakeTurnstile }).turnstile = fake
  return fake
}

function TurnstileHarness({ siteKey, onReady }: { siteKey: string; onReady: (get: (k?: string) => Promise<string>) => void }) {
  const { getToken, containerRef } = useInvisibleTurnstile({ siteKey, action: "test" })
  onReady(getToken)
  return <TurnstileInvisibleMount containerRef={containerRef} />
}

describe("useInvisibleTurnstile", () => {
  async function mount(siteKey = "key-1"): Promise<(k?: string) => Promise<string>> {
    let getToken: ((k?: string) => Promise<string>) | undefined
    await render(<TurnstileHarness siteKey={siteKey} onReady={(get) => { getToken = get }} />)
    return getToken!
  }

  it("renders once per site key and resolves tokens", async () => {
    const fake = installTurnstile()
    const getToken = await mount()
    expect(await getToken()).toBe("tok")
    expect(await getToken()).toBe("tok")
    expect(fake.render).toHaveBeenCalledTimes(1)
    expect(await getToken("key-2")).toBe("tok")
    expect(fake.remove).toHaveBeenCalledWith("widget-1")
    expect(fake.render).toHaveBeenCalledTimes(2)
  })

  it("rejects on error, expiry, execute failures and missing config", async () => {
    installTurnstile("error")
    let getToken = await mount()
    await expect(getToken()).rejects.toThrow("Turnstile challenge failed")

    installTurnstile("expired")
    getToken = await mount("key-x")
    await expect(getToken()).rejects.toThrow(/expired/)

    installTurnstile("throw")
    getToken = await mount("key-y")
    await expect(getToken()).rejects.toThrow("execute broke")

    getToken = await mount("")
    await expect(getToken()).rejects.toThrow("site key is not configured")
  })

  /** Capture the injected script tag instead of letting happy-dom fetch it. */
  function captureScript(): () => HTMLScriptElement {
    let captured: HTMLScriptElement | undefined
    const realGetById = document.getElementById.bind(document)
    vi.spyOn(document.head, "appendChild").mockImplementation(<T extends Node>(node: T): T => {
      captured = node as unknown as HTMLScriptElement
      return node
    })
    vi.spyOn(document, "getElementById").mockImplementation((id: string) => (
      id === "cf-turnstile-script" && captured ? captured : realGetById(id)
    ))
    return () => captured!
  }

  it("loads the Turnstile script when the API is missing", async () => {
    const script$ = captureScript()
    const getToken = await mount()
    const pending = getToken()
    const script = script$()
    expect(script.src).toContain("challenges.cloudflare.com")

    installTurnstile()
    script.onload?.(new Event("load"))
    expect(await pending).toBe("tok")
  })

  it("rejects when the script fails to load", async () => {
    const script$ = captureScript()
    const getToken = await mount()
    const pending = getToken()
    const script = script$()
    const second = getToken()
    script.onerror?.(new Event("error"))
    script.dispatchEvent(new Event("error"))
    await expect(pending).rejects.toThrow("failed to load")
    await expect(second).rejects.toThrow("Turnstile script failed")
  })

  it("removes the widget on unmount", async () => {
    const fake = installTurnstile()
    const getToken = await mount()
    await getToken()
    await act(async () => {
      root.unmount()
    })
    expect(fake.remove).toHaveBeenCalledWith("widget-1")
    root = createRoot(container)
  })
})

describe("ContactForm", () => {
  function fill(name: string, value: string): void {
    const field = container.querySelector(`[name="${name}"]`) as HTMLInputElement
    field.value = value
  }

  async function submit(): Promise<void> {
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  it("submits fields with a Turnstile token and shows success", async () => {
    installTurnstile()
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    await render(<ContactForm turnstileSiteKey="site" onSubmit={onSubmit} compact source="pricing" />)
    fill("name", "Ada")
    fill("email", "ada@example.com")
    fill("message", "Hello there, I'd like a demo.")
    await submit()
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name: "Ada",
      email: "ada@example.com",
      company: undefined,
      source: "pricing",
      turnstileToken: "tok",
    }))
    expect(container.textContent).toContain("Message sent")
  })

  it("shows an error when the security check is unavailable or submit fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })))
    const onSubmit = vi.fn()
    await render(<ContactForm onSubmit={onSubmit} />)
    await submit()
    expect(container.textContent).toContain("Security check is unavailable")
    expect(onSubmit).not.toHaveBeenCalled()

    installTurnstile()
    await render(<ContactForm turnstileSiteKey="site" onSubmit={vi.fn().mockRejectedValue("nope")} />)
    fill("company", "Acme")
    await submit()
    expect(container.textContent).toContain("Could not send your message")
  })

  it("resolves the site key from /turnstile.json at submit time", async () => {
    installTurnstile()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ siteKey: "remote" }))))
    const onSubmit = vi.fn().mockRejectedValue(new Error("server said no"))
    await render(<ContactForm onSubmit={onSubmit} idPrefix="c2" />)
    await submit()
    expect(container.textContent).toContain("server said no")
  })
})
