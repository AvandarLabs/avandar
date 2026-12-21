#!/usr/bin/env node
// Records a scene file into a captioned mp4.
//
//   node capture.mjs <scene.mjs> [--out <dir>] [--mode showcase|bug] [--no-frames]
//
// The scene module exports:
//   export const video = { name, mode?, viewport? }
//   export async function prepare({ browser }) { ... }   // optional, never recorded
//   export default async function record(capture, prepared) { ... }
//
// Outputs in <dir> (default: an `out/` folder next to the scene file):
//   <name>.mp4, <name>.srt, review/<name>/ (frames + contact-sheet.jpg),
//   raw/<name>/ (segment webms + segments.json), shots/ (snapshots).
// Exit code 1 means no video was built. The error says why.
import { mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { launchBrowser } from "./lib/browser.mjs";
import { buildVideo, printBuildSummary } from "./lib/build-video.mjs";
import { MODES, buildOverlayScript } from "./lib/overlay-script.mjs";
import { createSegment } from "./lib/segment.mjs";

const DEFAULT_VIEWPORT = { width: 1600, height: 1000 };

function _readOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: "string" },
      mode: { type: "string" },
      "no-frames": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help || positionals.length !== 1) {
    console.log(
      "Usage: node capture.mjs <scene.mjs> [--out <dir>] [--mode showcase|bug] [--no-frames]",
    );
    process.exit(values.help ? 0 : 2);
  }
  return { scenePath: resolve(positionals[0]), ...values };
}

async function _loadScene(scenePath) {
  const scene = await import(pathToFileURL(scenePath).href);
  if (typeof scene.default !== "function" || !scene.video?.name) {
    throw new Error(
      "A scene must export `video` with a `name` and a default record(capture) function.",
    );
  }
  return scene;
}

/**
 * Creates the `capture` controller passed to a scene's `record(capture)` hook,
 * enforcing unique segment names so recordings never overwrite each other.
 */
export function createCapture({
  browser,
  mode,
  viewport,
  rawDir,
  shotsDir,
  segmentFactory = createSegment,
}) {
  const overlayScript = buildOverlayScript(mode);
  const segments = [];
  const openSegments = new Set();
  const usedNames = new Set();
  return {
    mode,
    viewport,
    segments,
    /** Opens a new recorded browser context (a fresh profile by default). */
    segment: async (name, contextOptions = {}) => {
      if (usedNames.has(name)) {
        throw new Error(
          `Segment name "${name}" was already used. Give each segment a unique name.`,
        );
      }
      usedNames.add(name);
      const segment = await segmentFactory({
        browser,
        name,
        mode,
        viewport,
        rawDir,
        shotsDir,
        overlayScript,
        contextOptions,
      });
      openSegments.add(segment);
      const end = segment.end;
      segment.end = async () => {
        openSegments.delete(segment);
        const result = await end();
        segments.push(result);
        return result;
      };
      return segment;
    },
    /** Ends every segment the scene left open, so each one is saved. */
    endOpenSegments: async () => {
      for (const segment of [...openSegments]) {
        await segment.end();
      }
    },
  };
}

async function _recordScene({ scene, mode, outDir }) {
  const viewport = scene.video.viewport ?? DEFAULT_VIEWPORT;
  const rawDir = join(outDir, "raw", scene.video.name);
  rmSync(rawDir, { recursive: true, force: true });
  mkdirSync(rawDir, { recursive: true });
  const browser = await launchBrowser();
  try {
    const prepared = scene.prepare
      ? await scene.prepare({ browser })
      : undefined;
    const capture = createCapture({
      browser,
      mode,
      viewport,
      rawDir,
      shotsDir: join(outDir, "shots"),
    });
    await scene.default(capture, prepared);
    await capture.endOpenSegments();
    writeFileSync(
      join(rawDir, "segments.json"),
      JSON.stringify(
        { name: scene.video.name, mode, viewport, segments: capture.segments },
        null,
        2,
      ),
    );
    return { rawDir, segments: capture.segments };
  } finally {
    await browser.close();
  }
}

async function _main() {
  const options = _readOptions();
  const scene = await _loadScene(options.scenePath);
  const mode = options.mode ?? scene.video.mode ?? "showcase";
  if (!MODES.includes(mode)) {
    throw new Error(`Unknown mode "${mode}". Use one of: ${MODES.join(", ")}.`);
  }
  const outDir = resolve(
    options.out ?? join(dirname(options.scenePath), "out"),
  );
  const { rawDir, segments } = await _recordScene({ scene, mode, outDir });
  if (!segments.length) {
    throw new Error(
      "The scene recorded no segments. Call capture.segment(name).",
    );
  }
  const result = buildVideo({
    outDir,
    rawDir,
    name: scene.video.name,
    segments,
    withReviewFrames: !options["no-frames"],
  });
  printBuildSummary(mode, result);
}

function _isCliEntrypoint() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return (
      realpathSync(process.argv[1]) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (_isCliEntrypoint()) {
  _main().catch((error) => {
    console.error(`\nNo video was built. ${error.stack ?? error}`);
    process.exit(1);
  });
}
