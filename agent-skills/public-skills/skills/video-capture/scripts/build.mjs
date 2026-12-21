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
  const { name, mode, segments } = JSON.parse(
    readFileSync(manifestPath, "utf8"),
  );
  const safeName = assertSafeName(name, "manifest video name");
  const existingVideoPath = resolveWithinDir({
    baseDir: outDir,
    parts: [`${safeName}.mp4`],
    label: "video path",
  });
  const hadPriorVideo = isExistingRegularFile(existingVideoPath);
  try {
    const result = buildVideo({
      outDir,
      rawDir,
      name: safeName,
      segments,
      withReviewFrames: !values["no-frames"],
    });
    printBuildSummary(mode, result);
  } catch (error) {
    if (error.priorVideoUntouched === undefined && hadPriorVideo) {
      error.priorVideoUntouched = true;
      error.staleVideoPath = existingVideoPath;
    }
    throw error;
  }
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
    const staleNote =
      error?.priorVideoUntouched && error?.staleVideoPath
        ? `\nNote: existing ${error.staleVideoPath} is from an earlier run and was left untouched.`
        : "";
    console.error(`\nNo video was built. ${error.stack ?? error}${staleNote}`);
    process.exit(1);
  }
}
