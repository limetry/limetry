/**
 * Vitest configuration for `\@limetry/ui`.
 *
 * Source files compile JSX through NativeWind's runtime (tsconfig
 * `jsxImportSource: "nativewind"`), which pulls in React Native. Tests compile
 * JSX with React's own runtime and alias React Native, NativeWind and
 * lucide-react-native to DOM-friendly stand-ins so components render in
 * happy-dom.
 */

import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

const shim = (name: string): string => fileURLToPath(new URL(`./test/${name}`, import.meta.url))

export default defineConfig({
  oxc: {
    jsx: {
      runtime: "automatic",
      importSource: "react",
    },
  },
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: shim("react-native-shim.tsx") },
      { find: /^nativewind$/, replacement: shim("nativewind-shim.ts") },
      { find: /^lucide-react-native$/, replacement: "lucide-react" },
    ],
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
