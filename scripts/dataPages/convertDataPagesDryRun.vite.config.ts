import { mergeConfig } from "vite";
import scriptConfig from "../../vite.script.config";

// Both Vite and vite-node skip repository env files when envDir is false.
/** Vite configuration for running the conversion dry-run script. */
export default mergeConfig(scriptConfig, { envDir: false });
