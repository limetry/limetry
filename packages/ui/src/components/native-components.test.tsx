// @vitest-environment happy-dom
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { colorScheme } from "../../test/nativewind-shim"
import * as ui from "../index"
import { marketingChromeCss } from "../lib/marketing-chrome-css"
import { buildSiteFooterLinks } from "../lib/site-footer-links"
import { SITE_HERO_HEADLINE, SITE_HERO_STATS } from "../lib/site-hero-copy"
import { ContactForm } from "./contact-form"
import { DrawerMenu } from "./drawer-menu"
import type { DrawerLinkProps, NavItem } from "./drawer-menu.types"
import { ChartIcon, HomeIcon, KeyIcon, MenuIcon, RulesIcon, ShieldIcon, TerminalIcon, UserIcon, XIcon } from "./icons"
import { SiteHeader } from "./site-header"
import { ThemeToggle } from "./theme-toggle"

  ; (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

async function render(node: ReactNode): Promise<void> {
  await act(async () => {
    root.render(node)
  })
}

async function press(element: Element | null | undefined): Promise<void> {
  if (!element) throw new Error("element not found")
  await act(async () => {
    ; (element as HTMLElement).click()
  })
}

function byLabel(label: string): Element | null {
  return container.querySelector(`[aria-label="${label}"]`)
}

function Link({ href, children, onPress, onClick }: DrawerLinkProps) {
  return (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault()
        onPress?.()
        onClick?.()
      }}
    >
      {children}
    </a>
  )
}

const items: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/docs", label: "Docs", children: [{ href: "/docs/install", label: "Install" }] },
  { href: "/pricing", label: "Pricing" },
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
  colorScheme.current = "light"
})

describe("primitive components", () => {
  it("renders buttons with text or custom children in every variant", async () => {
    const onPress = vi.fn()
    await render(
      <>
        <ui.Button onPress={onPress}>Save</ui.Button>
        <ui.Button variant="secondary" size="sm">{"Count: "}{3}</ui.Button>
        <ui.Button variant="destructive" size="lg">{null}{"x"}{false}</ui.Button>
        <ui.Button variant="ghost"><span data-testid="custom">icon</span></ui.Button>
        <ui.Button variant="outline">{[]}</ui.Button>
      </>,
    )
    expect(container.textContent).toContain("Save")
    expect(container.textContent).toContain("Count: 3")
    expect(container.querySelector("[data-testid=custom]")).not.toBeNull()
    await press(container.querySelector("button"))
    expect(onPress).toHaveBeenCalled()
  })

  it("renders badges, cards, inputs and headers", async () => {
    await render(
      <>
        <ui.Badge>Default</ui.Badge>
        <ui.Badge variant="success">OK</ui.Badge>
        <ui.Card className="c"><span>Body</span></ui.Card>
        <ui.CardHeader title="Card" description="Desc" action={<span>Act</span>} />
        <ui.CardHeader title="Bare" />
        <ui.Input label="Email" hint="We never share it" />
        <ui.Input label="Name" error="Required" />
        <ui.Input />
        <ui.TextArea label="Message" rows={6} />
        <ui.FormSection title="Section"><span>Fields</span></ui.FormSection>
        <ui.PageHeader title="Page" description="About" action={<span>New</span>} />
        <ui.PageHeader title="Plain" />
        <ui.EmptyState title="Nothing" description="Yet" action={<span>Create</span>} />
        <ui.EmptyState title="Empty" description="No action" />
        <ui.AlertBanner message="Saved" variant="success" />
        <ui.AlertBanner message="Heads up" />
        <ui.StatCard label="Requests" value="12" change="+5%" trend="up" icon={<span>i</span>} />
        <ui.StatCard label="Errors" value={0} change="-1" trend="down" />
        <ui.StatCard label="Flat" value="1" />
      </>,
    )
    const text = container.textContent ?? ""
    for (const expected of ["Default", "Body", "Desc", "Act", "We never share it", "Required", "Fields", "About", "Create", "Saved", "Requests", "+5%"]) {
      expect(text).toContain(expected)
    }
    expect(container.querySelector("textarea")).not.toBeNull()
  })

  it("renders logo variants", async () => {
    await render(
      <>
        <ui.Logo />
        <ui.Logo variant="mark" iconSource={{ uri: "/icon.png" }} />
        <ui.Logo variant="product" productSource={{ uri: "/product.png" }} label="Product" />
        <ui.Logo variant="product" />
      </>,
    )
    expect(container.querySelector('img[src="/product.png"]')).not.toBeNull()
    expect(container.querySelector('img[src="/icon.png"]')).not.toBeNull()
    expect(container.textContent).toContain("Limetry")
  })

  it("renders the native footer", async () => {
    const links = buildSiteFooterLinks({
      ossWebOrigin: "https://limetry.org",
      cloudAppOrigin: "https://app.limetry.com",
      openApiHref: "/openapi",
      githubUrl: "https://github.com/limetry/limetry",
    })
    await render(<ui.SiteFooter links={links} brand={<span>Brand</span>} LinkComponent={Link} version="9.9.9" />)
    expect(container.textContent).toContain("9.9.9")
    await render(<ui.SiteFooter links={links} brand="B" LinkComponent={Link} />)
    expect(container.textContent).not.toContain("9.9.9")
  })

  it("exposes shared copy and CSS", () => {
    expect(SITE_HERO_HEADLINE).toBeTruthy()
    expect(SITE_HERO_STATS.length).toBeGreaterThan(0)
    expect(marketingChromeCss.length).toBeGreaterThan(0)
  })
})

describe("icons and theme toggle", () => {
  it("picks icon colors from classes and color scheme", async () => {
    const classes = [
      undefined,
      "text-emerald-500",
      "text-slate-400",
      "text-slate-900",
      "text-slate-100",
      "dark:text-slate-100",
      "dark:text-slate-500",
      "text-red-500",
    ]
    for (const scheme of ["light", "dark"] as const) {
      colorScheme.current = scheme
      await render(
        <>
          {classes.map((className, index) => <ShieldIcon key={index} className={className} />)}
          <KeyIcon /><RulesIcon /><ChartIcon /><UserIcon /><HomeIcon /><TerminalIcon /><MenuIcon /><XIcon />
        </>,
      )
      expect(container.querySelectorAll("svg").length).toBe(classes.length + 8)
    }
  })

  it("toggles theme", async () => {
    const onToggle = vi.fn()
    await render(<ThemeToggle resolvedTheme="dark" onToggle={onToggle} />)
    await press(byLabel("Switch to light mode"))
    expect(onToggle).toHaveBeenCalled()
    await render(<ThemeToggle resolvedTheme="light" onToggle={onToggle} />)
    expect(byLabel("Switch to dark mode")).not.toBeNull()
  })
})

describe("native navigation", () => {
  it("drawer renders nothing when closed and closes on backdrop or link press", async () => {
    const onOpenChange = vi.fn()
    await render(<DrawerMenu open={false} onOpenChange={onOpenChange} items={items} pathname="/" LinkComponent={Link} />)
    expect(container.innerHTML).toBe("")

    await render(
      <DrawerMenu
        open
        onOpenChange={onOpenChange}
        items={items}
        pathname="/docs/install"
        LinkComponent={Link}
        renderIcon={(icon) => <i data-icon={icon} />}
        footer={<span>Footer</span>}
        header={<span>Header</span>}
      />,
    )
    expect(container.textContent).toContain("Install")
    expect(container.textContent).toContain("Header")
    expect(container.querySelector("[data-icon=home]")).not.toBeNull()

    await press(byLabel("Close navigation menu"))
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    onOpenChange.mockClear()
    await press(container.querySelector('a[href="/pricing"]'))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("drawer expands and collapses inactive branches", async () => {
    await render(<DrawerMenu open onOpenChange={vi.fn()} items={items} pathname="/pricing" LinkComponent={Link} topOffset={10} />)
    expect(container.textContent).not.toContain("Install")
    await press(byLabel("Expand Docs"))
    expect(container.textContent).toContain("Install")
    await press(byLabel("Collapse Docs"))
    expect(container.textContent).not.toContain("Install")
  })

  it("header toggles its drawer and reports navigation", async () => {
    const onNavigate = vi.fn()
    const onMenuOpenChange = vi.fn()
    await render(
      <SiteHeader
        brand="Brand"
        brandHref="/"
        items={items}
        pathname="/"
        LinkComponent={Link}
        onNavigate={onNavigate}
        onMenuOpenChange={onMenuOpenChange}
      />,
    )
    await press(byLabel("Open navigation menu"))
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(true)
    await press(container.querySelector('[data-modal] a[href="/pricing"]'))
    expect(onNavigate).toHaveBeenCalled()
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(false)

    await render(<SiteHeader brand="B" brandHref="/" items={items} pathname="/" LinkComponent={Link} menuOpen />)
    expect(byLabel("Close navigation menu")).not.toBeNull()
  })
})

describe("native ContactForm", () => {
  async function type(placeholder: string, value: string): Promise<void> {
    const field = container.querySelector(`[placeholder="${placeholder}"]`) as HTMLInputElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!
      setter.call(field, value)
      field.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  function placeholders(): string[] {
    return Array.from(container.querySelectorAll("input, textarea")).map(
      (el) => el.getAttribute("placeholder") ?? "",
    )
  }

  it("submits trimmed values and shows success", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    await render(<ContactForm onSubmit={onSubmit} source="footer" />)
    const [namePh, emailPh, companyPh, messagePh] = placeholders()
    await type(namePh!, "Ada")
    await type(emailPh!, "ada@example.com")
    await type(companyPh!, "  ")
    await type(messagePh!, "Hello")
    await press(Array.from(container.querySelectorAll("button")).at(-1))
    expect(onSubmit).toHaveBeenCalledWith({
      name: "Ada", email: "ada@example.com", company: undefined, message: "Hello", source: "footer",
    })
    expect(container.textContent).toContain("Message sent")
  })

  it("shows submit errors", async () => {
    await render(<ContactForm onSubmit={vi.fn().mockRejectedValue(new Error("Rate limited"))} compact />)
    await press(Array.from(container.querySelectorAll("button")).at(-1))
    expect(container.textContent).toContain("Rate limited")

    await render(<ContactForm key="2" onSubmit={vi.fn().mockRejectedValue("nope")} />)
    await press(Array.from(container.querySelectorAll("button")).at(-1))
    expect(container.textContent).toContain("Could not send your message")
  })
})
