import { mergeConfig } from "vite";
import scriptConfig from "../../vite.script.config";

// Both Vite and vite-node skip repository env files when envDir is false.
export default mergeConfig(scriptConfig, { envDir: false });
