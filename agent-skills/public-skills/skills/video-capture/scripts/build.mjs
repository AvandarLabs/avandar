#!/usr/bin/env node
// Rebuilds the mp4, SRT and review frames from an earlier recording without
// re-recording, e.g. after changing trims in raw/<name>/segments.json by hand.
//
//   node build.mjs <out-dir> <name> [--no-frames]
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  buildVideo,
  formatBuildFailure,
  isExistingRegularFile,
  printBuildSummary,
} from "./lib/build-video.mjs";
import {
  assertSafeName,
  assertSafeRealPath,
  resolveWithinDir,
} from "./lib/paths.mjs";

function _main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "no-frames": { type: "boolean", default: false } },
  });
  if (positionals.length !== 2) {
    console.log("Usage: node build.mjs <out-dir> <name> [--no-frames]");
    process.exit(2);
  }
  const outDir = resolve(positionals[0]);
  const dirName = assertSafeName(positionals[1], "video name");
  let existingVideoPath = resolveWithinDir({
    baseDir: outDir,
    parts: [`${dirName}.mp4`],
    label: "video path",
  });
  let hadPriorVideo = isExistingRegularFile(existingVideoPath);
  let mode = null;
  let result = null;
  try {
    const rawDir = resolveWithinDir({
      baseDir: outDir,
      parts: ["raw", dirName],
      label: "raw directory",
    });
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
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    mode = manifest.mode;
    const safeName = assertSafeName(manifest.name, "manifest video name");
    existingVideoPath = resolveWithinDir({
      baseDir: outDir,
      parts: [`${safeName}.mp4`],
      label: "video path",
    });
    hadPriorVideo = isExistingRegularFile(existingVideoPath);
    result = buildVideo({
      outDir,
      rawDir,
      name: safeName,
      segments: manifest.segments,
      withReviewFrames: !values["no-frames"],
    });
  } catch (error) {
    if (!result && error.priorVideoUntouched === undefined && hadPriorVideo) {
      error.priorVideoUntouched = true;
      error.staleVideoPath = existingVideoPath;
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
  try {
    _main();
  } catch (error) {
    console.error(formatBuildFailure(error));
    process.exit(1);
  }
}
