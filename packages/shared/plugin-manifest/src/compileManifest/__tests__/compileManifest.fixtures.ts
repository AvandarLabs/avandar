import { compileManifest } from "@plugin-manifest/compileManifest/compileManifest.ts";
import { PluginManifestError } from "@plugin-manifest/compileManifest/PluginManifestError/PluginManifestError.ts";
import { expect } from "vitest";
import type { PluginLocaleMessages } from "@plugin-manifest/strings/getLocalizedTextFromManifestStrings.ts";

/** Base valid manifest YAML shared by `compileManifest` test suites. */
export const VALID_YAML = `
id: avandar.epidemiology
name: "%plugin.name%"
description: "%plugin.description%"
version: "0.1.0"
license: MIT
engines:
  avandar: "^1"
entry: src/index.tsx
icon: chart-dots
contributes:
  commands:
    - id: regression.linear
      title: "%regression.linear.title%"
      icon: trending-up
`;

/** Default locale map shared by `compileManifest` test suites. */
export const LOCALES = {
  /** En used by the compile manifest test assertions. */
  en: {
    "plugin.name": "Epidemiology",
    "plugin.description": "Statistical tools.",
    "regression.linear.title": "Linear regression",
    "regression.unused": "Not referenced by the manifest",
  },
  /** Es used by the compile manifest test assertions. */
  es: { "plugin.name": "Epidemiología" },
};

/** Compiles `yamlText` against default or custom locales for tests. */
export function compileTestManifest(
  yamlText: string,
  locales: PluginLocaleMessages = LOCALES,
): ReturnType<typeof compileManifest> {
  return compileManifest({
    yamlText,
    sourcePath: "plugins/epi/ava.yaml",
    locales,
  });
}

/** Asserts `run` throws `PluginManifestError` and returns its issues list. */
export function getCompileIssues(run: () => unknown): readonly string[] {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(PluginManifestError);
    return (error as PluginManifestError).issues;
  }
  return expect.unreachable();
}
