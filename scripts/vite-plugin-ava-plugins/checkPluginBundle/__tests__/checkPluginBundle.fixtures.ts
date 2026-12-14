import { checkPluginBundle } from "../checkPluginBundle";
import type { ChunkSummary } from "../checkPluginBundle";
import type { Rollup } from "vite";

/** Module path constants shared across plugin bundle checks. */
export const AI_TOOL_HANDLER_MODULE =
  "/repo/src/lib/plugins/invokePluginAiToolHandler/invokePluginAiToolHandler.ts";
/** Ai tool runner module available to check plugin bundle tests. */
export const AI_TOOL_RUNNER_MODULE =
  "/repo/src/lib/plugins/runPluginAiTool/runPluginAiTool.ts";
/** Plugins directory available to check plugin bundle tests. */
export const PLUGINS_DIRECTORY = "/repo/plugins";
/** Plugin code module available to check plugin bundle tests. */
export const PLUGIN_CODE_MODULE = "/repo/plugins/epidemiology/src/index.tsx";
/** Plugin host module available to check plugin bundle tests. */
export const PLUGIN_HOST_MODULE =
  "/repo/src/lib/plugins/PluginHost/PluginHost.tsx";
/** Runner module available to check plugin bundle tests. */
export const RUNNER_MODULE =
  "/repo/src/lib/plugins/runPluginCommand/runPluginCommand.ts";
/** SDK module available to check plugin bundle tests. */
export const SDK_MODULE = "/repo/packages/web/plugin-sdk/definePlugin.ts";
/** Viz runtime module available to check plugin bundle tests. */
export const VIZ_RUNTIME_MODULE =
  "/repo/src/lib/plugins/vizs/PluginVizRuntime/PluginVizRuntime.tsx";

/** Builds a chunk summary fixture with defaults for empty fields. */
export function makeChunk(
  overrides: Partial<ChunkSummary> & { fileName: string },
): ChunkSummary {
  return {
    isEntry: false,
    imports: [],
    dynamicImports: [],
    moduleLengths: {},
    ...overrides,
  };
}

/**
 * The chunk graph of a correct build. The entry lazily loads the workspace
 * layout and the Data Explorer route. The layout statically imports the chunk
 * holding the plugin index and lazily loads the command runner. The index's
 * loaders reach the plugin's manifest, locales, and code, and the code shares
 * an SDK chunk with the runner.
 */
const CORRECT_CHUNKS: readonly ChunkSummary[] = [
  makeChunk({
    fileName: "index.js",
    isEntry: true,
    dynamicImports: ["layout.js", "explorer.js"],
  }),
  makeChunk({
    fileName: "layout.js",
    imports: ["index.js", "plugin-index.js"],
    dynamicImports: ["runner.js"],
    moduleLengths: { [PLUGIN_HOST_MODULE]: 4_000 },
  }),
  makeChunk({
    fileName: "plugin-index.js",
    dynamicImports: ["manifest.js", "code.js", "locales.js"],
    moduleLengths: { "\0virtual:ava-plugin-index": 300 },
  }),
  makeChunk({ fileName: "explorer.js", imports: ["index.js"] }),
  makeChunk({
    fileName: "manifest.js",
    moduleLengths: { "\0virtual:ava-plugin-manifest/avandar.epi": 900 },
  }),
  makeChunk({
    fileName: "locales.js",
    moduleLengths: { "\0virtual:ava-plugin-locales/avandar.epi": 900 },
  }),
  makeChunk({
    fileName: "code.js",
    imports: ["sdk.js"],
    moduleLengths: { [PLUGIN_CODE_MODULE]: 9_000 },
  }),
  makeChunk({
    fileName: "runner.js",
    imports: ["sdk.js"],
    moduleLengths: { [RUNNER_MODULE]: 6_000 },
  }),
  makeChunk({ fileName: "sdk.js", moduleLengths: { [SDK_MODULE]: 1_000 } }),
];

/** `CORRECT_CHUNKS` with the chunks of the same file name replaced or added. */
export function makeCorrectChunks(
  overrides: readonly ChunkSummary[] = [],
): ChunkSummary[] {
  const overrideFileNames = new Set(
    overrides.map((chunk) => {
      return chunk.fileName;
    }),
  );
  return [
    ...CORRECT_CHUNKS.filter((chunk) => {
      return !overrideFileNames.has(chunk.fileName);
    }),
    ...overrides,
  ];
}

/** Runs `checkPluginBundle` against `PLUGINS_DIRECTORY` for `chunks`. */
export function checkChunks(
  chunks: readonly ChunkSummary[],
  pluginCount: number = 1,
): string[] {
  return checkPluginBundle({
    pluginsDirectory: PLUGINS_DIRECTORY,
    pluginCount,
    chunks,
  });
}

/**
 * Builds a bundle fixture with only the fields `makeChunkSummariesFromBundle`
 * reads.
 */
export function makeBundleFromOutputs(
  outputs: Record<string, object>,
): Rollup.OutputBundle {
  return outputs as unknown as Rollup.OutputBundle;
}
