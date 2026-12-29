import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { runOxlintWithFixes } from "./OxlintRuleTestHelpers";
import { writeRootConfigCopy } from "./writeRootConfigCopy";

/*
 * The root configuration turns the rule's `canImportUtils` option on only
 * where `@avandar/utils` can load. A fix elsewhere would add an import that
 * fails at run time, which no type check catches.
 */

const SOURCE = "export const ids = rows.map(({ id }) => {\n  return id;\n});\n";
const COVERED_PATHS = [
  "apps/ava-video-producer/src/rows.ts",
  "apps/pipeline-server/src/rows.ts",
  "packages/shared/models/src/rows.ts",
  "packages/web/ui/src/rows.tsx",
  "scripts/i18n/rows.ts",
  "shared/rows.ts",
  "src/rows.tsx",
  "supabase/functions/chat/rows.ts",
  "tests/e2e/rows.ts",
];
const UNCOVERED_PATHS = [
  "apps/desktop/src/rows.ts",
  "apps/difit-wrapper/src/rows.ts",
  "packages/lint/core/src/rows.ts",
  "packages/shared/logger/src/rows.ts",
  "packages/shared/plugin-manifest/src/rows.ts",
  "packages/shared/utils/src/rows.ts",
  "packages/web/browser-utils/src/rows.ts",
  "packages/web/hooks/src/rows.ts",
  "packages/web/plugin-sdk/src/rows.ts",
  "packages/web/plugin-ui/src/rows.tsx",
  "plugins/epidemiology/src/rows.tsx",
  "scripts/agent-frontends/rows.ts",
  "scripts/ci/rows.ts",
  "scripts/docs/rows.ts",
  "scripts/lint-benchmark/rows.ts",
  "scripts/plugins/rows.ts",
  "scripts/reviews/rows.ts",
  "scripts/skills/rows.ts",
  "scripts/test-runners/rows.ts",
  "scripts/vite-plugin-ava-plugins/rows.ts",
  "scripts/vitest-test-classifier/rows.ts",
  "tests/data/rows.ts",
  "tests/plugins/rows.ts",
  "tests/vitestAliases.ts",
  "vite.config.ts",
];

const directory: string = mkdtempSync(join(tmpdir(), "property-helper-root-"));
let reportedPaths: ReadonlySet<string>;

beforeAll(async () => {
  const paths = [...COVERED_PATHS, ...UNCOVERED_PATHS];
  paths.forEach((path) => {
    mkdirSync(join(directory, dirname(path)), { recursive: true });
    writeFileSync(join(directory, path), SOURCE);
  });
  writeRootConfigCopy({
    directory,
    jsPluginNames: new Set(["avandar"]),
    typeAware: false,
  });
  const { diagnostics } = await runOxlintWithFixes({
    directory,
    fileCount: paths.length,
    fixArgs: [],
  });
  reportedPaths = new Set(
    diagnostics
      .filter(({ code }) => {
        return code === "avandar(property-helper-callbacks)";
      })
      .map(({ filename }) => {
        return filename;
      }),
  );
});

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

it.each(COVERED_PATHS)("reports inline callbacks in %s", (path) => {
  expect(reportedPaths.has(path)).toBe(true);
});

it.each(UNCOVERED_PATHS)("leaves %s without a utils import", (path) => {
  expect(reportedPaths.has(path)).toBe(false);
});
