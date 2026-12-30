/**
 * Guards the property comparison helpers against the production build's
 * transforms. `vite build` runs every module through Babel before esbuild,
 * while Vitest skips Babel for modules without Lingui macros, so a helper
 * that passes its unit tests can still fail to build.
 */
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { describe, expect, it } from "vitest";

type ComparisonHelper = (
  path: "count",
  threshold: number,
) => (row: { count: number }) => boolean;

const REPO_ROOT: string = resolve(import.meta.dirname, "../..");
const UTILS_SOURCE: string = resolve(REPO_ROOT, "packages/shared/utils/src");

async function _buildHelper(name: string): Promise<ComparisonHelper> {
  const result = await build({
    configFile: false,
    root: REPO_ROOT,
    mode: "production",
    logLevel: "silent",
    envDir: false,
    publicDir: false,
    // Mirrors `reactWithLinguiMacro` in `vite.config.ts`.
    plugins: [
      react({ babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] } }),
    ],
    resolve: { alias: { "@utils": UTILS_SOURCE } },
    build: {
      write: false,
      minify: false,
      rollupOptions: {
        input: resolve(UTILS_SOURCE, `objects/hofs/${name}/${name}.ts`),
        preserveEntrySignatures: "strict",
      },
    },
  });
  if (!("output" in result)) {
    throw new Error(`Expected one build output for ${name}.`);
  }
  const encoded = encodeURIComponent(result.output[0].code);
  const moduleUrl = `data:text/javascript,${encoded}`;
  const builtModule: Record<string, ComparisonHelper> = await import(moduleUrl);
  const helper = builtModule[name];
  if (!helper) {
    throw new Error(`The build output does not export ${name}.`);
  }
  return helper;
}

describe("comparison helpers in the production build", () => {
  it.each([
    { name: "propGt", expected: [false, false, true] },
    { name: "propGte", expected: [false, true, true] },
    { name: "propLt", expected: [true, false, false] },
    { name: "propLte", expected: [true, true, false] },
  ])(
    "$name keeps its comparisons after the Babel and esbuild transforms",
    async ({ name, expected }) => {
      const helper = await _buildHelper(name);
      const rows = [{ count: -1 }, { count: 0 }, { count: 1 }];

      expect(rows.map(helper("count", 0))).toEqual(expected);
    },
    30_000,
  );
});
