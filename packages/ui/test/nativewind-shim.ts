/**
 * Test stand-in for `nativewind`, exposing a controllable color scheme.
 */

export const colorScheme = { current: "light" as "light" | "dark" }

export function useColorScheme(): { colorScheme: "light" | "dark" } {
  return { colorScheme: colorScheme.current }
}
