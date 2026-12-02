import { defineConfig } from "tsup";

/** Builds the package bundle and type declarations. */
export const tsup = defineConfig({
  // One entry per declared `exports` subpath.
  entry: {
    index: "src/index.ts",
  },
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  treeshake: true,
  target: "node22",
  outDir: "dist",
});
