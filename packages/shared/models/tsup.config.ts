import { defineConfig } from "tsup";

/** Builds the package bundle and type declarations. */
export const tsup = defineConfig({
  // One entry per declared `exports` subpath.
  entry: {
    index: "src/index.ts",
    zod: "src/zod/index.ts",
  },
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: true,
  treeshake: true,
  target: "es2022",
  outDir: "dist",
});
