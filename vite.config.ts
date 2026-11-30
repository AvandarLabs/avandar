import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lingui } from "@lingui/vite-plugin";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { loadEnv, runnerImport } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { VitePWA } from "vite-plugin-pwa";
import tsconfigPaths from "vite-tsconfig-paths";
import { defaultExclude, defineConfig } from "vitest/config";
import { classifyFrontendTestFiles } from "./scripts/vitest-test-classifier/vitestTestClassifier";
import { VitestOptimizeBarrels } from "./tests/plugins/VitestOptimizeBarrels/VitestOptimizeBarrels";
import type * as VitePluginAvaPluginsModule from "./scripts/vite-plugin-ava-plugins/vitePluginAvaPlugins";
import type { PluginOption } from "vite";
import type { ViteUserConfig } from "vitest/config";

// Read rather than import package.json so this does not depend on
// `resolveJsonModule` being enabled in the Node-side tsconfig. Exposed to the
// app as `import.meta.env.VITE_APP_VERSION` and recorded on every analytics
// event, so a regression can be correlated with the release that shipped it.
const { version: appVersion } = JSON.parse(
  readFileSync("./package.json", "utf-8"),
) as { version: string };

// Wraps `react()` with the Lingui macro babel plugin. This is required:
// Lingui macros (<Trans>, t``, msg``, plural()) are compile-time transforms
// that must run inside React's babel pipeline. Registering
// `@lingui/babel-plugin-lingui-macro` as a standalone Vite plugin would not
// see JSX/TSX, so the macros would survive into the bundle and crash at
// runtime. Do not register `react()` separately; always use this wrapper so
// both the test and prod plugin arrays below share one configured pipeline.
const reactWithLinguiMacro = () => {
  return react({
    babel: {
      plugins: ["@lingui/babel-plugin-lingui-macro"],
    },
  });
};

// In test mode, skip running Babel on files that do not import Lingui macros.
// Vite's esbuild handles TypeScript and React automatic JSX natively, so only
// files referencing `@lingui/` need the slower Babel macro pass.
const reactWithLinguiMacroForTests = (): PluginOption[] => {
  return reactWithLinguiMacro().map((plugin) => {
    if (plugin.name !== "vite:react-babel" || !plugin.transform) {
      return plugin;
    }
    const originalTransform = plugin.transform;
    return {
      ...plugin,
      transform(code, id, options) {
        if (!code.includes("@lingui/")) {
          return null;
        }
        return typeof originalTransform === "function"
          ? originalTransform.call(this, code, id, options)
          : originalTransform.handler.call(this, code, id, options);
      },
    };
  });
};

const createFrontendTestProjects = (
  repoRootDir: string,
): NonNullable<NonNullable<ViteUserConfig["test"]>["projects"]> => {
  const classified = classifyFrontendTestFiles(repoRootDir);
  // `scripts/test-runners/runFrontendTests.ts` executes `node-shared` and
  // `dom-shared` with `--no-isolate`, and `node-isolated` and `dom-isolated`
  // with default per-file fork isolation.
  const projectDefinitions = [
    {
      name: "node-shared",
      environment: "node",
      setupFiles: "./tests/vitest.node.setup.ts",
      include: [...classified["node-shared"]],
    },
    {
      name: "node-isolated",
      environment: "node",
      setupFiles: "./tests/vitest.node.setup.ts",
      include: [...classified["node-isolated"]],
    },
    {
      name: "dom-shared",
      environment: "./tests/vitestReusableHappyDomEnv.mjs",
      setupFiles: "./tests/vitest.dom.shared.setup.ts",
      include: [...classified["dom-shared"]],
    },
    {
      name: "dom-isolated",
      environment: "happy-dom",
      setupFiles: "./tests/vitest.setup.ts",
      include: [...classified["dom-isolated"]],
    },
  ];

  return projectDefinitions
    .filter((definition) => {
      return definition.include.length > 0;
    })
    .map((definition) => {
      return {
        extends: true,
        test: definition,
      };
    });
};

// Loads `vitePluginAvaPlugins` through Vite's module runner rather than a
// static import. Vite bundles this file with esbuild and leaves every bare
// import external, so a static import would have Node load the
// `@avandar/plugin-manifest` source directly and fail on its
// `@plugin-manifest/...` path aliases. The module runner resolves them with
// `vite-tsconfig-paths`. Only call it outside test mode, where the plugin is
// not registered. `runnerImport` is marked experimental in Vite 7, so its
// behavior may change in a minor release. The plugin is loaded once when the
// config is read, so editing the plugin's own source
// (`vitePluginAvaPlugins.ts` or `@avandar/plugin-manifest`) while `pnpm dev`
// runs needs a manual dev server restart.
const loadVitePluginAvaPlugins = async () => {
  const { module } = await runnerImport<typeof VitePluginAvaPluginsModule>(
    join(
      import.meta.dirname,
      "scripts/vite-plugin-ava-plugins/vitePluginAvaPlugins.ts",
    ),
    { root: import.meta.dirname, plugins: [tsconfigPaths()] },
  );
  return module.vitePluginAvaPlugins;
};

// https://vite.dev/config/
// The explicit return type keeps literal types such as `worker.format`, which
// an async function would otherwise widen to `string`.
export default defineConfig(async ({ mode }): Promise<ViteUserConfig> => {
  const env = loadEnv(mode, process.cwd(), "");
  const supabaseApiUrl = env.VITE_SUPABASE_API_URL ?? "";

  // vite-plugin-pwa serializes `urlPattern` callbacks via `Function#toString`,
  // which drops the surrounding closure and leaves any captured variable as a
  // free reference in the emitted `sw.js` (it caused `supabaseApiUrl is not
  // defined` on every routed fetch in prod). Use a RegExp instead: those are
  // serialized by value, so the supabase origin is baked into `sw.js` as a
  // literal.
  const escapeRegExp = (s: string) => {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  };
  const supabaseRestUrlPattern = supabaseApiUrl
    ? new RegExp(`^${escapeRegExp(supabaseApiUrl)}/rest/`)
    : undefined;

  return {
    define: {
      "import.meta.env.VITE_APP_VERSION": JSON.stringify(appVersion),
    },
    worker: {
      format: "es",
    },
    optimizeDeps: {
      // Pre-bundling adds node polyfills to Emscripten glue; breaks workers.
      exclude: ["@duckdb/duckdb-wasm"],

      // SheetJS is imported only by `src/workers/xlsxSniff.worker.ts`, which is
      // reached through a `?worker` import. Vite's startup dependency scanner
      // does not crawl into worker modules, so against a cold
      // `node_modules/.vite` it stays unbundled until the browser first
      // requests the worker, which happens mid-import right after the user
      // uploads an XLSX. Vite then optimizes it and broadcasts a full page
      // reload ("new dependencies optimized: xlsx"), wiping the import form's
      // file state. Listing it here pre-bundles it at server start instead.
      // Locally the cache is warm so the reload never fires; CI starts cold
      // every run, which is why only CI saw it.
      include: ["xlsx"],
    },
    plugins:
      mode === "test"
        ? [
            VitestOptimizeBarrels.createPlugin(import.meta.dirname),
            ...reactWithLinguiMacroForTests(),
            lingui(),
          ]
        : [
            TanStackRouterVite({
              target: "react",
              autoCodeSplitting: true,
              quoteStyle: "double",
              semicolons: true,
              routesDirectory: "src/routes",
              generatedRouteTree: "src/routeTree.gen.ts",
              routeTreeFileHeader: [
                "/* oxlint-disable */",
                "// @ts-nocheck",
                "// noinspection JSUnusedGlobalSymbols",
              ],
            }),
            (await loadVitePluginAvaPlugins())({
              isBundleCheckEnabled: process.env.AVA_PLUGIN_BUNDLE_CHECK === "1",
            }),
            reactWithLinguiMacro(),
            lingui(),
            nodePolyfills(),
            VitePWA({
              // Do not switch this to "autoUpdate": paired with
              // `workbox.clientsClaim`, that activates a new deploy on every
              // open tab the instant any one of them notices it, including
              // tabs mid-import or mid-query in DuckDB. "prompt" leaves a new
              // worker waiting until `registerServiceWorker.ts` explicitly
              // accepts it (via the update notification), and only the tab
              // that accepted it reloads.
              registerType: "prompt",
              injectRegister: false,
              workbox: {
                globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
                maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
                navigateFallback: "/index.html",
                navigateFallbackDenylist: [/^\/functions\//, /^\/auth\//],
                runtimeCaching: [
                  ...(supabaseRestUrlPattern
                    ? [
                        {
                          urlPattern: supabaseRestUrlPattern,
                          handler: "NetworkFirst" as const,
                          options: {
                            cacheName: "supabase-rest",
                            networkTimeoutSeconds: 4,
                            expiration: {
                              maxEntries: 500,
                              maxAgeSeconds: 7 * 24 * 60 * 60,
                            },
                          },
                        },
                      ]
                    : []),
                  {
                    urlPattern: ({ url }: { url: URL }) => {
                      return url.pathname.startsWith("/storage/v1/object");
                    },
                    handler: "NetworkOnly" as const,
                  },
                  {
                    // DuckDb fetches spatial / excel extension WASM
                    // from this CDN on every fresh init; CacheFirst lets
                    // prod (PWA) keep serving them when the user goes
                    // offline.
                    urlPattern: ({ url }: { url: URL }) => {
                      return url.origin === "https://extensions.duckdb.org";
                    },
                    handler: "CacheFirst" as const,
                    options: {
                      cacheName: "duckdb-extensions",
                      expiration: {
                        maxEntries: 30,
                        maxAgeSeconds: 30 * 24 * 60 * 60,
                      },
                      cacheableResponse: { statuses: [0, 200] },
                    },
                  },
                  {
                    // Self-hosted DuckDB core WASM (mvp + eh variants, ~35 MB
                    // each). Excluded from precache to keep first-load egress
                    // small; CacheFirst means the first user who triggers
                    // DuckDB pays the download once, then it's served from
                    // cache and works offline thereafter.
                    urlPattern: ({
                      url,
                      sameOrigin,
                    }: {
                      url: URL;
                      sameOrigin: boolean;
                    }) => {
                      return sameOrigin && url.pathname.endsWith(".wasm");
                    },
                    handler: "CacheFirst" as const,
                    options: {
                      cacheName: "app-wasm",
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 90 * 24 * 60 * 60,
                      },
                      cacheableResponse: { statuses: [0, 200] },
                    },
                  },
                ],
              },
              manifest: {
                name: "Avandar",
                short_name: "Avandar",
                theme_color: "#0e8a76",
                background_color: "#ffffff",
                display: "standalone",
                icons: [
                  {
                    src: "/logo.png",
                    sizes: "192x192",
                    type: "image/png",
                  },
                  {
                    src: "/logo.png",
                    sizes: "512x512",
                    type: "image/png",
                  },
                ],
              },
            }),
          ],
    resolve: {
      alias: {
        // `vite-plugin-pwa` (which provides this virtual module) is excluded
        // from the plugin list in test mode below, so nothing else resolves
        // it for `registerServiceWorker.ts`'s tests.
        ...(mode === "test"
          ? {
              "virtual:pwa-register":
                "/src/test-utils/virtualPwaRegisterStub.ts",
              "virtual:ava-plugin-index":
                "/src/test-utils/virtualAvaPluginIndexStub.ts",
            }
          : {}),
        "@": "/src",
        $: "/shared",
        "@clients": "/packages/shared/clients/src",
        "@logger": "/packages/shared/logger/src",
        "@models": "/packages/shared/models/src",
        "@modules": "/packages/shared/modules/src",
        "@utils": "/packages/shared/utils/src",
        "@ui": "/packages/web/ui/src",
        "@hooks": "/packages/web/hooks/src",
        "@query-hooks": "/packages/web/query-hooks/src",
        "@browser-utils": "/packages/web/browser-utils/src",
        "@plugin-manifest": "/packages/shared/plugin-manifest/src",
        "@plugin-sdk": "/packages/web/plugin-sdk/src",
        "@plugin-ui": "/packages/web/plugin-ui/src",
        "@sbfn": "/supabase/functions",
      },
    },
    publicDir: "public",
    test: {
      globals: true,
      globalSetup: "./tests/vitest.globalSetup.ts",
      exclude: [
        ...defaultExclude,
        "tests/e2e/**/*.spec.ts",
        ".agents/**",
        ".claude/**",
        "apps/**",
        "packages/**",
        "**/*.executed.test.ts",
      ],
      ...(mode === "test"
        ? {
            // Partition pure tests into shared non-isolated workers and keep
            // tests with module mocks, env/global mutations, or explicit
            // environment overrides in isolated workers.
            projects: createFrontendTestProjects(import.meta.dirname),
          }
        : {}),
    },
  };
});
