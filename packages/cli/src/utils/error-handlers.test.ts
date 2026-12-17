import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { describeCliError, describeHttpFailure, installCliErrorHandlers } from "./errors.js"

describe("describeCliError edge cases", () => {
  it("handles strings, non-errors and empty messages", () => {
    expect(describeCliError("  boom  ")).toBe("boom")
    expect(describeCliError("   ")).toBe("Request failed")
    expect(describeCliError(42)).toBe("Request failed")
    expect(describeCliError(new Error(""))).toBe("Request failed")
    expect(describeCliError(Object.assign(new Error(""), { code: "ENOTFOUND" }))).toBe("ENOTFOUND")
  })

  it("falls back to the status when JSON has no readable reason", () => {
    expect(describeHttpFailure(418, JSON.stringify({ error: 1 }))).toBe("HTTP 418")
    expect(describeHttpFailure(400, JSON.stringify({ message: " Bad input ", error: "x" }))).toBe("Bad input")
    expect(describeHttpFailure(400, JSON.stringify({ message: "  ", error: "fallback" }))).toBe("fallback")
  })
})

describe("installCliErrorHandlers", () => {
  const events = ["SIGINT", "SIGTERM", "SIGHUP", "uncaughtException", "unhandledRejection"] as const
  let before: Map<string, Array<(...args: unknown[]) => void>>
  let exit: ReturnType<typeof vi.spyOn>
  let stderr: ReturnType<typeof vi.spyOn>
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    before = new Map(events.map((event) => [event, process.listeners(event) as Array<(...args: unknown[]) => void>]))
    exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never)
    stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true)
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    for (const event of events) {
      for (const listener of process.listeners(event)) {
        if (!before.get(event)!.includes(listener as never)) {
          process.removeListener(event, listener as never)
        }
      }
    }
    vi.restoreAllMocks()
  })

  function added(event: (typeof events)[number]): (...args: unknown[]) => void {
    const listener = process.listeners(event).find((l) => !before.get(event)!.includes(l as never))
    if (!listener) throw new Error(`no ${event} listener installed`)
    return listener as (...args: unknown[]) => void
  }

  it("exits 130 once on signals", () => {
    installCliErrorHandlers()
    added("SIGINT")()
    added("SIGTERM")()
    expect(exit).toHaveBeenCalledTimes(1)
    expect(exit).toHaveBeenCalledWith(130)
    expect(stderr).toHaveBeenCalledWith("\nCancelled.\n")
  })

  it("treats prompt cancellations as cancel and other errors as failures", () => {
    installCliErrorHandlers()
    added("uncaughtException")(new Error("kaboom"))
    expect(exit).toHaveBeenLastCalledWith(1)
    expect(String(consoleError.mock.calls[0]![0])).toContain("kaboom")

    added("unhandledRejection")("rejected")
    expect(exit).toHaveBeenLastCalledWith(1)

    added("unhandledRejection")(Object.assign(new Error("x"), { name: "ExitPromptError" }))
    expect(exit).toHaveBeenLastCalledWith(130)
  })

  it("cancels on prompt cancellation from an uncaught exception", () => {
    installCliErrorHandlers()
    added("uncaughtException")(Object.assign(new Error("x"), { name: "AbortPromptError" }))
    expect(exit).toHaveBeenCalledWith(130)
  })
})
