import { registerHooks } from "node:module";
import { load } from "./load";

// Load with `--import tsx --import ./scripts/yaml/registerYaml.ts` for scripts
// that import authored YAML. tsx comes first so it can load this module. Hooks
// registered with `module.register` instead run on another thread, and every
// import of the process then waits for that thread.
registerHooks({ load });
