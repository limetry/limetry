/**
 * Resolves which API `limetry setup` should use (Cloud vs OSS).
 */

import {
  DEFAULT_LIMETRY_BASE_URL,
  DEFAULT_LIMETRY_CLOUD_BASE_URL,
  resolveLimetryCloudBaseUrl,
} from "@limetry/sdk"
import inquirer from "inquirer"

/**
 * Options shared with {@link setupCommand}.
 */
export type SetupCommandOptions = {
  /**
   * When true, use Limetry Cloud + default API URL without interactive prompts
   * for target or base URL. Still opens the browser for sign-in.
   */
  yes?: boolean
}

type SetupTarget = "oss" | "cloud"

/**
 * Resolves Cloud vs OSS + API URL for setup (shared by `--yes` and prompts).
 *
 * @param options - Setup flags.
 * @returns Target product and API base URL.
 */
export async function resolveSetupTarget(options: SetupCommandOptions = {}): Promise<{
  target: SetupTarget
  baseUrl: string
}> {
  if (options.yes) {
    return {
      target: "cloud",
      baseUrl: resolveLimetryCloudBaseUrl().replace(/\/$/, ""),
    }
  }

  const { target } = await inquirer.prompt<{ target: SetupTarget }>([
    {
      type: "select",
      name: "target",
      message: "Which API will this CLI use?",
      choices: [
        {
          name: `Limetry Cloud (organization) — ${DEFAULT_LIMETRY_CLOUD_BASE_URL}`,
          value: "cloud",
        },
        {
          name: `Self-hosted / OSS API — ${DEFAULT_LIMETRY_BASE_URL}`,
          value: "oss",
        },
      ],
      default: "cloud",
    },
  ])

  const defaultUrl = target === "cloud"
    ? resolveLimetryCloudBaseUrl()
    : DEFAULT_LIMETRY_BASE_URL

  const { url } = await inquirer.prompt<{ url: string }>([
    {
      type: "input",
      name: "url",
      message: "API base URL:",
      default: defaultUrl,
      validate: (input: string) => {
        try {
          new URL(input)
          return true
        } catch {
          return `Enter a valid URL (e.g. ${defaultUrl})`
        }
      },
    },
  ])

  return { target, baseUrl: url.trim().replace(/\/$/, "") }
}
