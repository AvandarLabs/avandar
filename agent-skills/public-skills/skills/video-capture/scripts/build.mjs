#!/usr/bin/env node
// Rebuilds the mp4, SRT and review frames from an earlier recording without
// re-recording, e.g. after changing trims in raw/<name>/segments.json by hand.
//
//   node build.mjs <out-dir> <name> [--no-frames]
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildVideo, printBuildSummary } from "./lib/build-video.mjs";
import { assertSafeName, resolveWithinDir } from "./lib/paths.mjs";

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
const { name, mode, segments } = JSON.parse(
  readFileSync(join(rawDir, "segments.json"), "utf8"),
);
const result = buildVideo({
  outDir,
  rawDir,
  name: assertSafeName(name, "manifest video name"),
  segments,
  withReviewFrames: !values["no-frames"],
});
printBuildSummary(mode, result);
