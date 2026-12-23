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
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { launchBrowser } from "./lib/browser.mjs";
import {
  buildVideo,
  formatBuildFailure,
  isExistingRegularFile,
  printBuildSummary,
  toWritableError,
  tryRemoveStageDir,
} from "./lib/build-video.mjs";
import { MODES, buildOverlayScript } from "./lib/overlay-script.mjs";
import {
  assertSafeName,
  assertSafeRealPath,
  resolveWithinDir,
} from "./lib/paths.mjs";
import { createSegment, normalizeViewport } from "./lib/segment.mjs";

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

/**
 * Creates the `capture` controller passed to a scene's `record(capture)` hook,
 * enforcing unique, safe segment names so recordings never overwrite each other.
 */
export function createCapture({
  browser,
  mode,
  viewport,
  rawDir,
  shotsDir,
  segmentFactory = createSegment,
}) {
  const resolvedViewport = normalizeViewport(viewport);
  const overlayScript = buildOverlayScript(mode);
  const segments = [];
  const openSegments = new Set();
  const usedNames = new Set();
  return {
    mode,
    viewport: resolvedViewport,
    segments,
    /** Opens a new recorded browser context (a fresh profile by default). */
    segment: async (name, contextOptions = {}) => {
      assertSafeName(name, "segment name");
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
        viewport: resolvedViewport,
        rawDir,
        shotsDir,
        overlayScript,
        contextOptions,
      });
      openSegments.add(segment);
      const end = segment.end;
      let endResultPromise = null;
      segment.end = () => {
        openSegments.delete(segment);
        if (!endResultPromise) {
          endResultPromise = Promise.resolve()
            .then(() => end())
            .then((result) => {
              segments.push(result);
              return result;
            });
        }
        return endResultPromise;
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

function _resolveManifestViewport({ fallbackViewport, segments }) {
  const viewports = segments
    .map((segment) => segment.viewport)
    .filter((vp) => vp && vp.width > 0 && vp.height > 0);
  if (!viewports.length) {
    return fallbackViewport;
  }
  return {
    width: Math.max(...viewports.map((vp) => vp.width)),
    height: Math.max(...viewports.map((vp) => vp.height)),
  };
}

async function _recordIntoStage({ scene, mode, outDir, stageRawDir }) {
  const viewport = normalizeViewport(scene.video.viewport ?? DEFAULT_VIEWPORT);
  const shotsDir = resolveWithinDir({
    baseDir: outDir,
    parts: ["shots"],
    label: "shots directory",
  });
  assertSafeRealPath({
    baseDir: outDir,
    targetPath: shotsDir,
    label: "shots directory",
  });
  mkdirSync(stageRawDir, { recursive: true });
  const browser = await launchBrowser();
  try {
    const prepared = scene.prepare
      ? await scene.prepare({ browser })
      : undefined;
    const capture = createCapture({
      browser,
      mode,
      viewport,
      rawDir: stageRawDir,
      shotsDir,
    });
    await scene.default(capture, prepared);
    await capture.endOpenSegments();
    const manifestViewport = _resolveManifestViewport({
      fallbackViewport: viewport,
      segments: capture.segments,
    });
    writeFileSync(
      join(stageRawDir, "segments.json"),
      JSON.stringify(
        {
          name: scene.video.name,
          mode,
          viewport: manifestViewport,
          segments: capture.segments,
        },
        null,
        2,
      ),
    );
    return capture.segments;
  } finally {
    await browser.close();
  }
}

async function _main() {
  const options = _readOptions();
  const scene = await _loadScene(options.scenePath);
  const safeName = assertSafeName(scene.video.name, "video name");
  const outDir = resolve(
    options.out ?? join(dirname(options.scenePath), "out"),
  );
  const existingVideoPath = resolveWithinDir({
    baseDir: outDir,
    parts: [`${safeName}.mp4`],
    label: "video path",
  });
  const hadPriorVideo = isExistingRegularFile(existingVideoPath);
  let stageDir = null;
  let mode = null;
  let result = null;
  try {
    mode = options.mode ?? scene.video.mode ?? "showcase";
    if (!MODES.includes(mode)) {
      throw new Error(
        `Unknown mode "${mode}". Use one of: ${MODES.join(", ")}.`,
      );
    }
    const finalRawDir = resolveWithinDir({
      baseDir: outDir,
      parts: ["raw", safeName],
      label: "raw directory",
    });
    const finalSrtPath = resolveWithinDir({
      baseDir: outDir,
      parts: [`${safeName}.srt`],
      label: "SRT path",
    });
    const finalReviewDir = resolveWithinDir({
      baseDir: outDir,
      parts: ["review", safeName],
      label: "review directory",
    });
    mkdirSync(outDir, { recursive: true });
    assertSafeRealPath({
      baseDir: outDir,
      targetPath: finalRawDir,
      label: "raw directory",
    });
    assertSafeRealPath({
      baseDir: outDir,
      targetPath: existingVideoPath,
      label: "video path",
    });
    assertSafeRealPath({
      baseDir: outDir,
      targetPath: finalSrtPath,
      label: "SRT path",
    });
    if (!options["no-frames"]) {
      assertSafeRealPath({
        baseDir: outDir,
        targetPath: finalReviewDir,
        label: "review directory",
      });
    }
    stageDir = mkdtempSync(join(outDir, ".vc-capture-"));
    const stageRawDir = join(stageDir, "raw");
    const segments = await _recordIntoStage({
      scene,
      mode,
      outDir,
      stageRawDir,
    });
    if (!segments.length) {
      throw new Error(
        "The scene recorded no segments. Call capture.segment(name).",
      );
    }
    result = buildVideo({
      outDir,
      rawDir: stageRawDir,
      name: safeName,
      segments,
      withReviewFrames: !options["no-frames"],
      extraOperations: [
        {
          sourcePath: stageRawDir,
          targetPath: finalRawDir,
          expectedKind: "directory",
          label: "raw directory",
        },
      ],
    });
    const cleanupError = tryRemoveStageDir(stageDir);
    if (cleanupError) {
      result.cleanupWarnings.push({
        dir: stageDir,
        message: cleanupError.message ?? String(cleanupError),
      });
    }
  } catch (thrown) {
    const error = toWritableError(thrown);
    if (!result && error.priorVideoUntouched === undefined && hadPriorVideo) {
      error.priorVideoUntouched = true;
      error.staleVideoPath = existingVideoPath;
    }
    if (stageDir && !error.backupDir) {
      const cleanupError = tryRemoveStageDir(stageDir);
      if (cleanupError) {
        error.leftoverStageDirs = [
          ...(error.leftoverStageDirs ?? []),
          stageDir,
        ];
      }
    }
    throw error;
  }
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
    console.error(formatBuildFailure(error));
    process.exit(1);
  });
}
