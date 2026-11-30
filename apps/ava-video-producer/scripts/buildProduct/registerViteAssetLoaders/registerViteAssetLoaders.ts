import path from "node:path";
import type { OnResolveArgs, OnResolveResult, PluginBuild } from "esbuild";

const WORKER_STUB_SOURCE = [
  "export default class VideoProducerWorkerStub {",
  "  constructor() {",
  '    throw new Error("Web workers are not supported in the video producer product bundle.");',
  "  }",
  "}",
].join("\n");

type BuildViteQueryTargetOptions = {
  builder: PluginBuild;
  args: OnResolveArgs;
  suffix: string;
  namespace: string;
};

async function _buildViteQueryTarget({
  builder,
  args,
  suffix,
  namespace,
}: Readonly<BuildViteQueryTargetOptions>): Promise<OnResolveResult> {
  const specifierWithoutQuery = args.path.slice(0, -suffix.length);
  const resolved = await builder.resolve(specifierWithoutQuery, {
    importer: args.importer,
    kind: args.kind,
    resolveDir: args.resolveDir,
  });
  return resolved.errors.length > 0
    ? { errors: resolved.errors }
    : {
        path: specifierWithoutQuery,
        namespace,
      };
}

/**
 * Called by `runBuildProductCommand` to register esbuild resolve and load hooks
 * for Vite `?worker` and `?url` imports in the product bundle.
 *
 * Worker modules resolve to a constructor stub that throws if instantiated,
 * while URL assets resolve to a deterministic relative path so large binary
 * files such as DuckDB WASM are not inlined into `product.js`.
 */
export function registerViteAssetLoaders(builder: PluginBuild): void {
  builder.onResolve({ filter: /\?worker$/ }, (args) => {
    return _buildViteQueryTarget({
      builder,
      args,
      suffix: "?worker",
      namespace: "vite-worker",
    });
  });
  builder.onLoad({ filter: /.*/, namespace: "vite-worker" }, () => {
    return {
      contents: WORKER_STUB_SOURCE,
      loader: "js",
    };
  });
  builder.onResolve({ filter: /\?url$/ }, (args) => {
    return _buildViteQueryTarget({
      builder,
      args,
      suffix: "?url",
      namespace: "vite-url",
    });
  });
  builder.onLoad({ filter: /.*/, namespace: "vite-url" }, (args) => {
    return {
      contents: `export default ${JSON.stringify(`/${path.posix.basename(args.path)}`)};`,
      loader: "js",
    };
  });
}
