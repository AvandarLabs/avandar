import { isBuiltin } from "node:module";
import type { PluginBuild } from "esbuild";

const NODE_BUILTIN_NAMESPACE = "node-builtin";

/**
 * Called by `runBuildProductCommand` to register browser-safe shims for Node
 * built-in modules imported by shared product helpers or transitive
 * dependencies.
 *
 * Bare built-in names that already resolve to an installed browser polyfill in
 * `node_modules` (such as `events` or `util`) keep that polyfill; `node:*`
 * imports and unresolved Node built-ins fall back to inert browser stubs.
 */
export function registerNodeBuiltinShims(builder: PluginBuild): void {
  builder.onResolve({ filter: /.*/ }, async (args) => {
    const pluginData = args.pluginData as
      | { skipNodeBuiltinShim?: boolean }
      | undefined;
    if (pluginData?.skipNodeBuiltinShim || !isBuiltin(args.path)) {
      return undefined;
    }
    if (args.path.startsWith("node:")) {
      return {
        path: args.path,
        namespace: NODE_BUILTIN_NAMESPACE,
      };
    }
    const resolved = await builder.resolve(args.path, {
      importer: args.importer,
      kind: args.kind,
      resolveDir: args.resolveDir,
      pluginData: { skipNodeBuiltinShim: true },
    });
    return resolved.errors.length === 0 && resolved.path
      ? undefined
      : {
          path: args.path,
          namespace: NODE_BUILTIN_NAMESPACE,
        };
  });
  builder.onLoad(
    { filter: /.*/, namespace: NODE_BUILTIN_NAMESPACE },
    (args) => {
      const isProcessModule =
        args.path === "node:process" || args.path === "process";
      return {
        contents: isProcessModule
          ? "module.exports = { env: {} };"
          : "module.exports = {};",
        loader: "js",
      };
    },
  );
}
