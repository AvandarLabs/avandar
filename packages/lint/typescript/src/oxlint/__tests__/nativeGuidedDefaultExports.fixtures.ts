import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

/** A module whose only export is a default export. */
export const DEFAULT_EXPORT_SOURCE =
  "/** Value used as a default-export fixture. */\nconst value = 1;\n\nexport default value;\n";

/**
 * Builds fixtures for the files the root configuration lets keep a default
 * export: tool configuration files and entry points that load one.
 */
export function createDefaultExportFixtures(): GuidedFixture[] {
  return [
    "vite.config.ts",
    "vitest.supabase.config.ts",
    "postcss.config.js",
    "eslint/video-theme-restrictions.js",
    "eslint/plugin-restrictions.js",
    "packages/lint/typescript/src/oxlint/index.js",
    "packages/lint/css/src/stylelint/index.js",
    "packages/lint/core/src/__tests__/agentOutputVariants.fixtures.js",
    "tests/e2e/setup/globalSetup.ts",
    "tests/e2e/setup/globalTeardown.ts",
    "shared/emails/FixtureEmail.tsx",
    "plugins/fixture/src/index.tsx",
    "apps/ava-video-producer/avandar-adapter/shims/knex.ts",
  ].map((path) => {
    return { path: path, source: DEFAULT_EXPORT_SOURCE, codes: [] };
  });
}
