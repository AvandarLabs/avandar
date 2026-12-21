// Finds Playwright in the project being recorded and launches headless
// Chromium, falling back to the newest installed headless shell when the
// build Playwright pins is not downloaded.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PACKAGE_NAMES = ["playwright", "@playwright/test", "playwright-core"];

async function importChromiumFrom(baseUrl) {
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
      // Not installed from this base; try the next package or base.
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
    const chromium = await importChromiumFrom(base);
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

function getBrowserCacheDirs() {
  return [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), "Library", "Caches", "ms-playwright"),
    join(homedir(), ".cache", "ms-playwright"),
  ].filter((dir) => dir && existsSync(dir));
}

/** Returns the newest installed `chrome-headless-shell` binary, or null. */
export function findInstalledHeadlessShell() {
  for (const cacheDir of getBrowserCacheDirs()) {
    const builds = readdirSync(cacheDir)
      .filter((name) => name.startsWith("chromium_headless_shell-"))
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    for (const build of builds.reverse()) {
      const buildDir = join(cacheDir, build);
      for (const platformDir of readdirSync(buildDir)) {
        const binary = join(buildDir, platformDir, "chrome-headless-shell");
        if (existsSync(binary)) {
          return binary;
        }
      }
    }
  }
  return null;
}

/**
 * Launches headless Chromium. `VIDEO_CAPTURE_CHROMIUM` picks a binary
 * explicitly; otherwise Playwright's own build is tried first.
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
