/**
 * Minimal DOM-backed stand-in for `react-native` used only by Vitest.
 *
 * React Native's real entry point ships Flow syntax that Vite cannot parse, so
 * tests alias `react-native` here. Host components map to plain DOM elements
 * and keep the props the UI package relies on (className, accessibility
 * labels, onPress, onChangeText) observable in happy-dom.
 */

import { createElement, type ReactNode } from "react"

type CommonProps = {
  children?: ReactNode
  className?: string
  accessibilityLabel?: string
  accessibilityRole?: string
  style?: unknown
  [key: string]: unknown
}

function domProps({ className, accessibilityLabel, accessibilityRole }: CommonProps) {
  return {
    className,
    "aria-label": accessibilityLabel,
    "data-role": accessibilityRole,
  }
}

export function View(props: CommonProps) {
  return createElement("div", domProps(props), props.children)
}

export function Text(props: CommonProps) {
  return createElement("span", domProps(props), props.children)
}

export function Pressable(props: CommonProps & { onPress?: () => void; disabled?: boolean }) {
  return createElement(
    "button",
    { ...domProps(props), type: "button", disabled: props.disabled, onClick: () => props.onPress?.() },
    typeof props.children === "function" ? (props.children as (s: { pressed: boolean }) => ReactNode)({ pressed: false }) : props.children,
  )
}

export function TextInput(props: CommonProps & {
  value?: string
  placeholder?: string
  multiline?: boolean
  onChangeText?: (value: string) => void
}) {
  return createElement(props.multiline ? "textarea" : "input", {
    ...domProps(props),
    value: props.value ?? "",
    placeholder: props.placeholder,
    onChange: (event: { target: { value: string } }) => props.onChangeText?.(event.target.value),
  })
}

export function Image(props: CommonProps & { source?: unknown }) {
  const source = props.source as { uri?: string } | string | number | undefined
  const src = typeof source === "object" && source ? source.uri : String(source ?? "")
  return createElement("img", { ...domProps(props), src, alt: props.accessibilityLabel ?? "" })
}

export function Modal(props: CommonProps & { visible?: boolean; onRequestClose?: () => void }) {
  return props.visible ? createElement("div", { "data-modal": "true" }, props.children) : null
}

export const StyleSheet = {
  absoluteFill: {},
  create<T>(styles: T): T {
    return styles
  },
}

export type PressableProps = CommonProps
export type ViewProps = CommonProps
export type TextInputProps = CommonProps
export type ImageSourcePropType = unknown
