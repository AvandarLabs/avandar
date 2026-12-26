import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createReleasableApiServer } from "./createReleasableApiServer/createReleasableApiServer";
import { getSupabaseUrlFromEnv } from "./supabaseEnv";

/** Which version of the app the web server hands out. */
type Release = "installed" | "newer";

/** How the API answers requests for the main table. */
type MainTable = "present" | "missing" | "unreachable";

type RunningApp = {
  setRelease: (nextRelease: Release) => void;
  setMainTable: (nextMainTable: MainTable) => void;
  stop: () => Promise<void>;
};

const APP_PORT = 48_730;
const API_PORT = 48_731;
const LOOPBACK_HOST = "127.0.0.1";
const APP_URL = `http://${LOOPBACK_HOST}:${APP_PORT}`;
const API_URL = `http://${LOOPBACK_HOST}:${API_PORT}`;
const BUILD_TIMEOUT_MS = 240_000;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

/**
 * Builds the app the way a release does, pointed at the API of this helper.
 *
 * - `--mode development` keeps the build away from `.env.production`, which on
 *   a developer's machine holds the live project's address.
 * - `NODE_ENV` is set because Playwright sets it to `test`, and the app
 *   registers its service worker only in a production build.
 */
function _build(buildDir: string): void {
  const require = createRequire(import.meta.url);
  const viteDir = path.dirname(require.resolve("vite/package.json"));
  execFileSync(
    process.execPath,
    [
      path.join(viteDir, "bin", "vite.js"),
      "build",
      "--mode",
      "development",
      "--outDir",
      buildDir,
      "--emptyOutDir",
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        VITE_APP_URL: APP_URL,
        VITE_SUPABASE_API_URL: API_URL,
        VITE_TURNSTILE_SITE_KEY: "",
      },
      // Run Vite directly so the timeout reaches the build process.
      timeout: BUILD_TIMEOUT_MS,
      killSignal: "SIGKILL",
      stdio: "inherit",
    },
  );
}

/**
 * Turns a built file into the one a newer release would serve. The page says
 * which release it is, and the service worker lists a changed page, which is
 * how a browser notices that there is a newer worker.
 */
function _toNewerRelease(
  options: Readonly<{ fileName: string; content: Buffer }>,
): Buffer {
  const { fileName, content } = options;
  if (fileName === "index.html") {
    return Buffer.from(
      content.toString().replace("<html", '<html data-release="newer"'),
    );
  }
  if (fileName === "sw.js") {
    const installed = content.toString();
    const newer = installed.replace(
      /(\{url:"index\.html",revision:")[^"]*/,
      "$1newer-release-index",
    );
    if (newer === installed) {
      throw new Error("The built service worker has no index.html revision");
    }
    return Buffer.from(newer);
  }
  return content;
}

function _listen(
  options: Readonly<{ server: http.Server; port: number }>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    options.server.once("error", reject);
    options.server.listen(options.port, LOOPBACK_HOST, resolve);
  });
}

function _close(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => {
      resolve();
    });
    server.closeAllConnections();
  });
}

function _createAppServer(
  options: Readonly<{
    buildDir: string;
    getRelease: () => Release;
    newerFiles: ReadonlyMap<string, Buffer>;
  }>,
): http.Server {
  const { buildDir, getRelease, newerFiles } = options;
  const pagePath = path.join(buildDir, "index.html");
  return http.createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", APP_URL);
    const requestedPath = path.join(buildDir, pathname);
    const isFile = path.extname(pathname) !== "" && existsSync(requestedPath);
    // Like the live host, every address that is not a file serves the page.
    const filePath = isFile ? requestedPath : pagePath;
    const fileName = path.relative(buildDir, filePath);
    response.writeHead(200, {
      "cache-control": "public, max-age=0, must-revalidate",
      "content-type":
        CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
    });
    response.end(
      (getRelease() === "newer" ? newerFiles.get(fileName) : undefined) ??
        readFileSync(filePath),
    );
  });
}

async function _startServers(buildDir: string): Promise<RunningApp> {
  let release: Release = "installed";
  let mainTable: MainTable = "present";
  const newerFiles = new Map(
    ["index.html", "sw.js"].map((fileName) => {
      const content = readFileSync(path.join(buildDir, fileName));
      return [fileName, _toNewerRelease({ fileName, content })] as const;
    }),
  );

  const appServer = _createAppServer({
    buildDir,
    getRelease: () => {
      return release;
    },
    newerFiles,
  });
  const api = createReleasableApiServer({
    upstreamUrl: getSupabaseUrlFromEnv(),
    getMainTable: () => {
      return mainTable;
    },
  });

  await _listen({ server: appServer, port: APP_PORT });
  try {
    await _listen({ server: api.server, port: API_PORT });
  } catch (error) {
    await _close(appServer);
    throw error;
  }

  return {
    setRelease: (nextRelease) => {
      release = nextRelease;
    },
    setMainTable: (nextMainTable) => {
      mainTable = nextMainTable;
    },
    stop: async () => {
      await Promise.all([_close(appServer), api.close()]);
      rmSync(buildDir, { recursive: true, force: true });
    },
  };
}

async function _start(): Promise<RunningApp> {
  const buildDir = mkdtempSync(path.join(tmpdir(), "avandar-e2e-release-"));
  try {
    _build(buildDir);
    return await _startServers(buildDir);
  } catch (error) {
    rmSync(buildDir, { recursive: true, force: true });
    throw error;
  }
}

/**
 * A production build of the app behind a web server that can switch to a newer
 * release, and an API that can lose the main table. The database itself is
 * never changed: everything else is passed on to the local Supabase.
 */
export const ReleasableApp = {
  /** Where the built app is served. */
  url: APP_URL,
  /**
   * Builds an isolated copy and starts both servers on the installed release.
   */
  start: _start,
};
