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
// Exit code 1 means no video was built. The error says why, and how to finish
// the video when it was recorded but could not be built.
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { launchBrowser } from "./lib/browser.mjs";
import {
  formatBuildFailure,
  makeWritableErrorFromThrownValue,
  recordPriorVideoUntouched,
} from "./lib/build-video/build-failure.mjs";
import { printBuildSummary } from "./lib/build-video/build-summary.mjs";
import { buildVideo } from "./lib/build-video/build-video.mjs";
import {
  getOutputPathsFromVideoName,
  getPriorVideoPathFromVideoName,
} from "./lib/build-video/output-paths.mjs";
import {
  cleanUpAfterFailure,
  cleanUpAfterSuccess,
} from "./lib/build-video/stage-dir.mjs";
import { isCliEntrypoint } from "./lib/cli-entrypoint.mjs";
import { MODES, buildOverlayScript } from "./lib/overlay-script.mjs";
import {
  assertSafeName,
  assertSafeRealPath,
  getPathWithinDir,
} from "./lib/paths.mjs";
import { createSegment } from "./lib/segment/segment.mjs";
import { normalizeViewport } from "./lib/segment/viewport.mjs";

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
  assertSafeName(scene.video.name, "video name");
  return scene;
}

function _reserveSegmentName({ name, usedNames }) {
  assertSafeName(name, "segment name");
  // On a case-insensitive disk, "Repro.webm" and "repro.webm" are one file.
  const reservedName = name.toLowerCase();
  if (usedNames.has(reservedName)) {
    throw new Error(
      `Segment name "${name}" was already used. Give each segment a unique name, ignoring case.`,
    );
  }
  usedNames.add(reservedName);
}

/**
 * Makes `segment.end()` save its result into `segments` exactly once, however
 * often it is called, and tracks the segment as open until then.
 */
function _trackSegmentEnd({ segment, segments, openSegments }) {
  openSegments.add(segment);
  const end = segment.end;
  let endResultPromise = null;
  segment.end = () => {
    openSegments.delete(segment);
    endResultPromise ??= Promise.resolve()
      .then(() => end())
      .then((result) => {
        segments.push(result);
        return result;
      });
    return endResultPromise;
  };
}

/**
 * Creates the `capture` controller passed to a scene's `record(capture)`
 * hook, which the scene uses to open recorded segments. Segment names must be
 * safe and unique, ignoring case, so recordings never overwrite each other.
 */
export function createCapture({
  browser,
  mode,
  viewport,
  rawDir,
  shotsDir,
  segmentFactory = createSegment,
}) {
  const captureViewport = normalizeViewport(viewport);
  const overlayScript = buildOverlayScript(mode);
  const segments = [];
  const openSegments = new Set();
  const usedNames = new Set();
  return {
    mode,
    viewport: captureViewport,
    segments,
    /** Opens a new recorded browser context (a fresh profile by default). */
    segment: async (name, contextOptions = {}) => {
      _reserveSegmentName({ name, usedNames });
      const segment = await segmentFactory({
        browser,
        name,
        mode,
        viewport: captureViewport,
        rawDir,
        shotsDir,
        overlayScript,
        contextOptions,
      });
      _trackSegmentEnd({ segment, segments, openSegments });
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

/** Returns the smallest size that holds every segment's viewport. */
function _buildManifestViewport({ fallbackViewport, segments }) {
  const viewports = segments
    .map((segment) => segment.viewport)
    .filter((viewport) => viewport?.width > 0 && viewport.height > 0);
  return viewports.length
    ? {
        width: Math.max(...viewports.map((viewport) => viewport.width)),
        height: Math.max(...viewports.map((viewport) => viewport.height)),
      }
    : fallbackViewport;
}

/** Writes the `segments.json` that `build.mjs` rebuilds the video from. */
function _writeManifest({ rawDir, name, mode, fallbackViewport, segments }) {
  const viewport = _buildManifestViewport({ fallbackViewport, segments });
  writeFileSync(
    join(rawDir, "segments.json"),
    JSON.stringify({ name, mode, viewport, segments }, null, 2),
  );
}

function _getShotsDir(outDir) {
  return assertSafeRealPath({
    baseDir: outDir,
    targetPath: getPathWithinDir({
      baseDir: outDir,
      parts: ["shots"],
      label: "shots directory",
    }),
    label: "shots directory",
  });
}

async function _recordSegments({ scene, mode, outDir, rawDir }) {
  const viewport = normalizeViewport(scene.video.viewport ?? DEFAULT_VIEWPORT);
  const shotsDir = _getShotsDir(outDir);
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
      shotsDir,
    });
    await scene.default(capture, prepared);
    await capture.endOpenSegments();
    _writeManifest({
      rawDir,
      name: scene.video.name,
      mode,
      fallbackViewport: viewport,
      segments: capture.segments,
    });
    return capture.segments;
  } finally {
    await browser.close();
  }
}

function _getMode({ options, scene }) {
  const mode = options.mode ?? scene.video.mode ?? "showcase";
  if (!MODES.includes(mode)) {
    throw new Error(`Unknown mode "${mode}". Use one of: ${MODES.join(", ")}.`);
  }
  return mode;
}

/** Fails before anything is recorded when an output could not be replaced. */
function _assertSafeOutputPaths({ outDir, outputPaths, withReviewFrames }) {
  [
    { targetPath: outputPaths.rawDir, label: "raw directory" },
    { targetPath: outputPaths.videoPath, label: "video path" },
    { targetPath: outputPaths.srtPath, label: "SRT path" },
    withReviewFrames
      ? { targetPath: outputPaths.reviewDir, label: "review directory" }
      : null,
  ]
    .filter(Boolean)
    .forEach(({ targetPath, label }) => {
      assertSafeRealPath({ baseDir: outDir, targetPath, label });
    });
}

async function _recordScene({ scene, mode, outDir, rawDir }) {
  const segments = await _recordSegments({ scene, mode, outDir, rawDir });
  if (!segments.length) {
    throw new Error(
      "The scene recorded no segments. Call capture.segment(name).",
    );
  }
  return segments;
}

function _buildFromStage({
  segments,
  videoName,
  outDir,
  stageRawDir,
  finalRawDir,
  withReviewFrames,
}) {
  return buildVideo({
    outDir,
    rawDir: stageRawDir,
    name: videoName,
    segments,
    withReviewFrames,
    extraOperations: [
      {
        sourcePath: stageRawDir,
        targetPath: finalRawDir,
        expectedKind: "directory",
        label: "raw directory",
      },
    ],
  });
}

async function _captureScene({ scene, options, outDir }) {
  const videoName = scene.video.name;
  const withReviewFrames = !options["no-frames"];
  const outputPaths = getOutputPathsFromVideoName({ outDir, videoName });
  const priorVideoPath = getPriorVideoPathFromVideoName({ outDir, videoName });
  let stageDir = null;
  let recordedRawDir = null;
  try {
    const mode = _getMode({ options, scene });
    mkdirSync(outDir, { recursive: true });
    _assertSafeOutputPaths({ outDir, outputPaths, withReviewFrames });
    stageDir = mkdtempSync(join(outDir, ".vc-capture-"));
    // Laid out like an output folder, so build.mjs can run on the stage.
    const { rawDir: stageRawDir } = getOutputPathsFromVideoName({
      outDir: stageDir,
      videoName,
    });
    const segments = await _recordScene({
      scene,
      mode,
      outDir,
      rawDir: stageRawDir,
    });
    recordedRawDir = stageRawDir;
    const result = _buildFromStage({
      segments,
      videoName,
      outDir,
      stageRawDir,
      finalRawDir: outputPaths.rawDir,
      withReviewFrames,
    });
    const cleanupWarnings = [
      ...result.cleanupWarnings,
      ...cleanUpAfterSuccess({ stageDir }),
    ];
    return { mode, result: { ...result, cleanupWarnings } };
  } catch (thrown) {
    const error = makeWritableErrorFromThrownValue(thrown);
    recordPriorVideoUntouched({ error, priorVideoPath });
    if (recordedRawDir && existsSync(recordedRawDir)) {
      error.keptRawDir = recordedRawDir;
    } else if (stageDir) {
      cleanUpAfterFailure({ error, stageDir });
    }
    throw error;
  }
}

async function _main() {
  const options = _readOptions();
  const scene = await _loadScene(options.scenePath);
  const outDir = resolve(
    options.out ?? join(dirname(options.scenePath), "out"),
  );
  const { mode, result } = await _captureScene({ scene, options, outDir });
  printBuildSummary(mode, result);
}

if (isCliEntrypoint(import.meta.url)) {
  _main().catch((error) => {
    console.error(formatBuildFailure(error));
    process.exit(1);
  });
}
