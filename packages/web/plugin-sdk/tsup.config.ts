import { defineConfig } from "tsup";

/** Builds the package bundle and type declarations. */
export const tsup = defineConfig({
  entry: { index: "src/index.ts" },
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  outDir: "dist",
  external: ["react", "react/jsx-runtime"],
});
