// Finds Playwright in the project being recorded and launches headless
// Chromium, falling back to the newest installed headless shell when the
// build Playwright pins is not downloaded.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PACKAGE_NAMES = ["playwright", "@playwright/test", "playwright-core"];

async function _importChromiumFrom(baseUrl) {
  const require = createRequire(baseUrl);
  for (const packageName of PACKAGE_NAMES) {
    try {
      const entry = require.resolve(packageName);
      const loaded = await import(pathToFileURL(entry).href);
      const chromium = loaded.chromium ?? loaded.default?.chromium;
      if (chromium) {
        return chromium;
      }
    } catch {
      // Not installed from this base. Try the next package or base.
    }
  }
  return null;
}

/**
 * Loads Playwright's `chromium` from the current project first, then from
 * wherever this skill is installed. The skill ships no node_modules.
 */
export async function loadChromium() {
  const bases = [
    pathToFileURL(join(process.cwd(), "noop.js")).href,
    import.meta.url,
  ];
  for (const base of bases) {
    const chromium = await _importChromiumFrom(base);
    if (chromium) {
      return chromium;
    }
  }
  throw new Error(
    "Playwright was not found. Install it in the project " +
      "(npm i -D playwright && npx playwright install chromium) and run " +
      "the capture from that project's directory.",
  );
}

function _getBrowserCacheDirs() {
  return [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), "Library", "Caches", "ms-playwright"),
    join(homedir(), ".cache", "ms-playwright"),
  ].filter((cacheDir) => cacheDir && existsSync(cacheDir));
}

/** Lists a cache folder's headless shell build folders, newest first. */
function _getHeadlessShellBuildDirs(cacheDir) {
  return readdirSync(cacheDir)
    .filter((name) => name.startsWith("chromium_headless_shell-"))
    .sort((firstName, secondName) => {
      return secondName.localeCompare(firstName, "en", { numeric: true });
    })
    .map((build) => join(cacheDir, build));
}

/** Returns the newest installed `chrome-headless-shell` binary, or null. */
export function findInstalledHeadlessShell() {
  const candidates = _getBrowserCacheDirs()
    .flatMap(_getHeadlessShellBuildDirs)
    .flatMap((buildDir) => {
      return readdirSync(buildDir).map((platformDir) => {
        return join(buildDir, platformDir, "chrome-headless-shell");
      });
    });
  return candidates.find((binary) => existsSync(binary)) ?? null;
}

/**
 * Launches headless Chromium. `VIDEO_CAPTURE_CHROMIUM` picks a binary
 * explicitly. Otherwise Playwright's own build is tried first.
 */
export async function launchBrowser() {
  const chromium = await loadChromium();
  if (process.env.VIDEO_CAPTURE_CHROMIUM) {
    return chromium.launch({
      headless: true,
      executablePath: process.env.VIDEO_CAPTURE_CHROMIUM,
    });
  }
  try {
    return await chromium.launch({ headless: true });
  } catch (error) {
    const fallback = findInstalledHeadlessShell();
    if (!fallback || !/Executable doesn't exist/.test(String(error))) {
      throw error;
    }
    console.warn(`Playwright's Chromium is missing; using ${fallback}`);
    return chromium.launch({ headless: true, executablePath: fallback });
  }
}
