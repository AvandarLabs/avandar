import { readFileSync } from "node:fs";
import { makeEsModuleFromYaml } from "./makeEsModuleFromYaml";
import type { LoadHookSync } from "node:module";

/**
 * Node module hook that supplies authored YAML imports as ES modules with
 * the parsed value as their default export. `registerYaml` registers it, so
 * scripts and tests run with `--import ./scripts/yaml/registerYaml.ts`.
 */
export const load: LoadHookSync = (url, context, nextLoad) => {
  const sourceUrl = new URL(url);
  if (sourceUrl.protocol !== "file:" || !/\.ya?ml$/.test(sourceUrl.pathname)) {
    return nextLoad(url, context);
  }
  return {
    format: "module",
    shortCircuit: true,
    source: makeEsModuleFromYaml(readFileSync(sourceUrl, "utf8")),
  };
};
