import { defineConfig } from "tsup";

/**
 * Named tsup configuration resolved by tsup to bundle `src/startJobServer.ts`
 * and its dependencies into `dist/index.cjs` for standalone Node execution.
 *
 * Keeps optional native `ws` addons (`bufferutil` and `utf-8-validate`)
 * external so the single-file bundle runs without native addons.
 */
export const tsup = defineConfig({
  entry: { index: "src/startJobServer.ts" },
  tsconfig: "tsconfig.build.json",
  format: ["cjs"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  sourcemap: true,
  clean: true,
  noExternal: [/^(?!bufferutil$|utf-8-validate$).*/],
});
