/**
 * CSP directive parser, desktop HTML policy assertions, and Vite desktop config
 * helpers used by `bootstrap.test.tsx`.
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { prop } from "@avandar/utils";
import type {
  ConfigEnv,
  Plugin,
  PluginOption,
  UserConfig,
  UserConfigExport,
} from "vite";

/** Exact directive-to-token map enforced for `tauri.conf.json` CSP. */
export const EXPECTED_DESKTOP_CSP: Readonly<Record<string, readonly string[]>> =
  {
    "base-uri": ["'none'"],
    "child-src": ["'none'"],
    "connect-src": ["'self'", "ipc:", "https://ipc.localhost"],
    "default-src": ["'none'"],
    "font-src": ["'self'"],
    "form-action": ["'none'"],
    "frame-ancestors": ["'none'"],
    "frame-src": ["'none'"],
    "img-src": ["'self'", "data:"],
    "object-src": ["'none'"],
    "script-src": ["'self'"],
    "style-src": ["'self'"],
    "style-src-attr": ["'unsafe-inline'"],
    "worker-src": ["'self'"],
  };

/** Parses a CSP string into a normalized directive map without duplicates. */
export function parseCspDirectiveMap(csp: string): Record<string, string[]> {
  return csp.split(";").reduce<Record<string, string[]>>((acc, segment) => {
    const tokens = segment
      .trim()
      .split(/\s+/)
      .filter((token) => {
        return token.length > 0;
      });
    const rawName = tokens[0];
    if (!rawName) {
      return acc;
    }
    const name = rawName.toLowerCase();
    if (Object.hasOwn(acc, name)) {
      throw new Error(`CSP repeats directive "${name}"`);
    }
    const values = tokens.slice(1).map((token) => {
      return token.toLowerCase();
    });
    return { ...acc, [name]: values };
  }, {});
}

/** Asserts exact CSP directive/token parity and clean desktop HTML entry. */
export function expectStrictDesktopPolicy(options: {
  csp: string;
  desktopHtml: string;
}): void {
  const parsed = parseCspDirectiveMap(options.csp);
  const actualKeys = Object.keys(parsed).sort();
  const expectedKeys = Object.keys(EXPECTED_DESKTOP_CSP).sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
    throw new Error(
      `CSP directive set mismatch: ${JSON.stringify(actualKeys)}`,
    );
  }
  expectedKeys.forEach((directive) => {
    const actualTokens = parsed[directive];
    const expectedTokens = EXPECTED_DESKTOP_CSP[directive];
    if (JSON.stringify(actualTokens) !== JSON.stringify(expectedTokens)) {
      throw new Error(
        `CSP "${directive}" mismatch: ${JSON.stringify(actualTokens)}`,
      );
    }
  });
  if (!options.desktopHtml.includes("data-ava-style-nonce")) {
    throw new Error("desktop.html must include data-ava-style-nonce");
  }
  ["fonts.googleapis.com", "featurebase", "/src/main.tsx"].forEach((banned) => {
    if (options.desktopHtml.includes(banned)) {
      throw new Error(`desktop.html must not contain "${banned}"`);
    }
  });
}

/** Reads `tauri.conf.json` CSP and `desktop.html` from the repository root. */
export async function readDesktopPolicyFiles(
  testDir: string,
): Promise<{ csp: string; desktopHtml: string }> {
  const repoRoot = resolve(testDir, "../../..");
  const tauriConfig = JSON.parse(
    await readFile(
      resolve(repoRoot, "apps/desktop/src-tauri/tauri.conf.json"),
      "utf8",
    ),
  ) as { app: { security: { csp?: string } } };
  const desktopHtml = await readFile(resolve(repoRoot, "desktop.html"), "utf8");
  return { csp: tauriConfig.app.security.csp ?? "", desktopHtml };
}

/** Flattens nested and promise-wrapped Vite plugin arrays into plugins. */
export async function flattenVitePlugins(
  plugins: PluginOption | PluginOption[] | undefined,
): Promise<Plugin[]> {
  if (!plugins) {
    return [];
  }
  const awaited = await plugins;
  if (!awaited || typeof awaited === "boolean") {
    return [];
  }
  if (Array.isArray(awaited)) {
    const nested = await Promise.all(
      awaited.map((item) => {
        return flattenVitePlugins(item);
      }),
    );
    return nested.flat();
  }
  return [awaited];
}

/** Returns plugin names from a resolved Vite config for assertions. */
export async function getPluginNamesFromViteConfig(
  config: UserConfig,
): Promise<string[]> {
  const plugins = await flattenVitePlugins(config.plugins);
  return plugins.map(prop("name"));
}

/** Builds a sentinel base Vite config matching `vite.config.ts`'s factory. */
export function makeSentinelBaseConfig(env: ConfigEnv): UserConfig {
  return {
    define: {
      "import.meta.env.VITE_APP_VERSION": '"0.0.0-test"',
      __SENTINEL_BUILD_IDENTITY__: JSON.stringify(
        `${env.command}:${env.mode}:sentinel`,
      ),
    },
    resolve: { alias: { "@": "/src", $: "/shared" } },
    plugins: [
      { name: "vite:react-babel" },
      { name: "lingui" },
      { name: "vite-plugin-pwa" },
      { name: "vite-plugin-pwa:build" },
    ],
  };
}

/** Evaluates a Vite config export with `targetEnv` and returns the config. */
export async function evaluateDesktopConfigExport(options: {
  configExport: UserConfigExport;
  env: ConfigEnv;
}): Promise<UserConfig> {
  return typeof options.configExport === "function"
    ? await options.configExport(options.env)
    : await options.configExport;
}

/** Asserts desktop Vite config inherited sentinel define and stripped PWA. */
export async function expectDesktopViteConfigInheritance(options: {
  resolvedConfig: UserConfig;
  receivedEnvs: ConfigEnv[];
  targetEnv: ConfigEnv;
}): Promise<void> {
  const { resolvedConfig, receivedEnvs, targetEnv } = options;
  if (JSON.stringify(receivedEnvs) !== JSON.stringify([targetEnv])) {
    throw new Error("Base vite.config factory did not receive matching env");
  }
  if (
    resolvedConfig.define?.__SENTINEL_BUILD_IDENTITY__ !==
    '"build:production:sentinel"'
  ) {
    throw new Error("Sentinel define was not inherited");
  }
  if (resolvedConfig.build?.outDir !== "dist-desktop") {
    throw new Error("Desktop outDir must be dist-desktop");
  }
  const pluginNames = await getPluginNamesFromViteConfig(resolvedConfig);
  if (
    !pluginNames.includes("vite:react-babel") ||
    !pluginNames.includes("lingui") ||
    pluginNames.some((name) => {
      return name.startsWith("vite-plugin-pwa");
    })
  ) {
    throw new Error(`Unexpected desktop plugin list: ${pluginNames.join(",")}`);
  }
}
