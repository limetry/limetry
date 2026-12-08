/**
 * Canonical marketing origins for MCP HTML chrome (header / footer / hero).
 *
 * @packageDocumentation
 */

import {
  LIMETRY_CLOUD_ORIGINS,
  LIMETRY_OSS_ORIGINS,
} from "@limetry/sdk"

/**
 * Shared destinations used by Hono marketing chrome on mcp.limetry.org.
 */
export const mcpMarketingOrigins = {
  ossWeb: LIMETRY_OSS_ORIGINS.web,
  api: LIMETRY_OSS_ORIGINS.api,
  cloudWeb: LIMETRY_CLOUD_ORIGINS.web,
  cloudApp: LIMETRY_CLOUD_ORIGINS.app,
  github: "https://github.com/limetry/limetry",
  discord: "https://discord.gg/VxUWz7cZP",
  iconSrc: `${LIMETRY_OSS_ORIGINS.web}/limetry-icon.svg`,
} as const
