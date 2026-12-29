import { resolve } from "node:path";
import { defineConfig } from "vite";
import baseViteConfig from "./vite.config";
import type { ConfigEnv, Plugin, PluginOption, UserConfig } from "vite";

const EXCLUDED_PLUGIN_PREFIXES = [
  "vite-plugin-pwa",
  "tanstack:",
  "tanstack-router:",
] as const;

function _isExcludedDesktopPlugin(name: string): boolean {
  return EXCLUDED_PLUGIN_PREFIXES.some((prefix) => {
    return name === prefix || name.startsWith(prefix);
  });
}

async function _collectDesktopPlugins(
  plugins: PluginOption | PluginOption[] | undefined,
): Promise<Plugin[]> {
  if (!plugins) {
    return [];
  }
  const awaited = await plugins;
  if (!awaited || typeof awaited === "boolean") {
    return [];
  }
  if (Array.isArray(awaited)) {
    const nested = await Promise.all(
      awaited.map((item) => {
        return _collectDesktopPlugins(item);
      }),
    );
    return nested.flat();
  }
  if (_isExcludedDesktopPlugin(awaited.name)) {
    return [];
  }
  return [awaited];
}

function _createDesktopHtmlPlugin(): Plugin {
  return {
    name: "avandar:desktop-html-entry",
    enforce: "post",
    configureServer: (server) => {
      server.middlewares.use((request, _response, continueChain) => {
        const rawUrl = request.url ?? "";
        const queryIndex = rawUrl.indexOf("?");
        const pathname =
          queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
        const search = queryIndex === -1 ? "" : rawUrl.slice(queryIndex);
        if (pathname === "/" || pathname === "/index.html") {
          request.url = `/desktop.html${search}`;
        }
        continueChain();
      });
    },
    generateBundle: {
      order: "post",
      handler: (_outputOptions, bundle) => {
        const desktopHtmlAsset = bundle["desktop.html"];
        if (!desktopHtmlAsset) {
          return;
        }
        desktopHtmlAsset.fileName = "index.html";
        delete bundle["desktop.html"];
        bundle["index.html"] = desktopHtmlAsset;
      },
    },
  };
}

async function _evaluateBaseConfig(env: ConfigEnv): Promise<UserConfig> {
  if (typeof baseViteConfig === "function") {
    return await baseViteConfig(env);
  }
  return await baseViteConfig;
}

/** Configures the Avandar desktop development server and local Tauri build. */
export default defineConfig(async (env: ConfigEnv): Promise<UserConfig> => {
  const baseConfig = await _evaluateBaseConfig(env);
  const desktopPlugins = await _collectDesktopPlugins(baseConfig.plugins);

  return {
    define: {
      ...baseConfig.define,
    },
    worker: baseConfig.worker,
    optimizeDeps: baseConfig.optimizeDeps,
    resolve: baseConfig.resolve,
    publicDir: baseConfig.publicDir,
    plugins: [...desktopPlugins, _createDesktopHtmlPlugin()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
    },
    build: {
      ...baseConfig.build,
      outDir: "dist-desktop",
      emptyOutDir: true,
      rollupOptions: {
        ...baseConfig.build?.rollupOptions,
        input: resolve(import.meta.dirname, "desktop.html"),
      },
    },
  };
});
