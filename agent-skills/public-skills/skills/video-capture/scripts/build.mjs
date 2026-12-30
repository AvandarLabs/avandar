#!/usr/bin/env node
// Rebuilds the mp4, SRT and review frames from an earlier recording without
// re-recording, e.g. after changing trims in raw/<name>/segments.json by hand.
//
//   node build.mjs <out-dir> <name> [--no-frames]
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  formatBuildFailure,
  recordPriorVideoUntouched,
} from "./lib/build-video/build-failure.mjs";
import { printBuildSummary } from "./lib/build-video/build-summary.mjs";
import { buildVideo } from "./lib/build-video/build-video.mjs";
import {
  getOutputPathsFromVideoName,
  getPriorVideoPathFromVideoName,
} from "./lib/build-video/output-paths.mjs";
import { isCliEntrypoint } from "./lib/cli-entrypoint.mjs";
import { assertSafeName, assertSafeRealPath } from "./lib/paths.mjs";

function _readOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "no-frames": { type: "boolean", default: false } },
  });
  if (positionals.length !== 2) {
    console.log("Usage: node build.mjs <out-dir> <name> [--no-frames]");
    process.exit(2);
  }
  return {
    outDir: resolve(positionals[0]),
    recordingName: assertSafeName(positionals[1], "video name"),
    withReviewFrames: !values["no-frames"],
  };
}

function _readManifest({ outDir, rawDir }) {
  assertSafeRealPath({
    baseDir: outDir,
    targetPath: rawDir,
    label: "raw directory",
  });
  const manifestPath = join(rawDir, "segments.json");
  assertSafeRealPath({
    baseDir: rawDir,
    targetPath: manifestPath,
    label: "segments manifest",
  });
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function _rebuild({ outDir, recordingName, withReviewFrames }) {
  const { rawDir } = getOutputPathsFromVideoName({
    outDir,
    videoName: recordingName,
  });
  let priorVideoPath = getPriorVideoPathFromVideoName({
    outDir,
    videoName: recordingName,
  });
  try {
    const manifest = _readManifest({ outDir, rawDir });
    // The manifest names the video, so it can differ from the raw folder.
    const videoName = assertSafeName(manifest.name, "manifest video name");
    priorVideoPath = getPriorVideoPathFromVideoName({ outDir, videoName });
    const result = buildVideo({
      outDir,
      rawDir,
      name: videoName,
      segments: manifest.segments,
      withReviewFrames,
    });
    return { mode: manifest.mode, result };
  } catch (error) {
    recordPriorVideoUntouched({ error, priorVideoPath });
    throw error;
  }
}

function _main() {
  const { mode, result } = _rebuild(_readOptions());
  printBuildSummary(mode, result);
}

if (isCliEntrypoint(import.meta.url)) {
  try {
    _main();
  } catch (error) {
    console.error(formatBuildFailure(error));
    process.exit(1);
  }
}
