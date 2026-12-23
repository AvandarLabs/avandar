// Turns recorded segments into the deliverables: an H.264 mp4 with
// faststart, an SRT sidecar, and review frames: one per caption and one per
// click, each set tiled into a sheet an agent can read in one look.
// All outputs are staged in a temporary directory inside `outDir` and promoted
// together in one rollback-safe transaction only after the full build succeeds.
import { execFileSync } from "node:child_process";
import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { inspect } from "node:util";
import {
  assertSafeName,
  assertSafeRealPath,
  resolveWithinDir,
} from "./paths.mjs";
import {
  buildConcatFilter,
  buildSrt,
  createCuesFromSegments,
  findShortCues,
  getClickFrameTimes,
  getReviewFrameTimes,
} from "./timeline.mjs";

const FPS = 25;
const SHEET_COLUMNS = 3;

/** Seconds after a click when its effect is at its largest. */
const CLICK_PEAK_SECONDS = 0.2;

/** Shortest time a caption should stay on screen to be read. */
export const MIN_CAPTION_SECONDS = 3;

function _getTool(name) {
  return process.env[name.toUpperCase()] ?? name;
}

function _runTool({ name, args }) {
  return execFileSync(_getTool(name), args, {
    stdio: ["ignore", "pipe", "inherit"],
  }).toString();
}

function _lstatOrNull(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") {
      return null;
    }
    throw error;
  }
}

/** Returns true when `targetPath` is an existing regular file (not a symlink or directory). */
export function isExistingRegularFile(targetPath) {
  const stat = _lstatOrNull(targetPath);
  return Boolean(stat && stat.isFile());
}

/**
 * Removes a temporary staging directory, returning any error instead of
 * throwing so cleanup failures never mask a primary build error or a
 * completed commit.
 */
export function tryRemoveStageDir(stageDir) {
  try {
    rmSync(stageDir, { recursive: true, force: true });
    return null;
  } catch (error) {
    return error;
  }
}

/**
 * Returns `thrown` when it is an Error that accepts new properties. Anything
 * else (null, a string, a frozen Error) is wrapped in a new Error, so callers
 * can record recovery details on whatever a scene throws.
 */
export function toWritableError(thrown) {
  if (thrown instanceof Error && Object.isExtensible(thrown)) {
    return thrown;
  }
  const message = typeof thrown === "string" ? thrown : inspect(thrown);
  return new Error(message, { cause: thrown });
}

/** Formats a build or capture failure message with accurate recovery notes. */
export function formatBuildFailure(error) {
  const notes = [];
  if (error?.priorVideoUntouched && error?.staleVideoPath) {
    notes.push(
      `Note: existing ${error.staleVideoPath} is from an earlier run and was left untouched.`,
    );
  }
  if (error?.rollbackFailed) {
    const targets = error.unrecoveredTargets?.length
      ? ` (${error.unrecoveredTargets.join(", ")})`
      : "";
    const backups = error.backupDir
      ? `backup files were kept in ${error.backupDir}`
      : "there was no earlier version to restore";
    notes.push(`Recovery: rollback failed${targets}; ${backups}.`);
  }
  if (error?.leftoverStageDirs?.length && !error?.backupDir) {
    notes.push(
      `Note: temporary staging ${error.leftoverStageDirs.length === 1 ? "directory" : "directories"} ${error.leftoverStageDirs.join(", ")} could not be removed automatically.`,
    );
  }
  const suffix = notes.length ? `\n${notes.join("\n")}` : "";
  return `\nNo video was built. ${error?.stack ?? error}${suffix}`;
}

/** Reads an mp4's duration in seconds with ffprobe. */
export function probeDurationSeconds(videoPath) {
  const output = _runTool({
    name: "ffprobe",
    args: [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      videoPath,
    ],
  });
  return Number(output.trim());
}

/** Reads a video file's `{ width, height }` in pixels with ffprobe. */
export function probeVideoSize(videoPath) {
  const output = _runTool({
    name: "ffprobe",
    args: [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=p=0:s=x",
      videoPath,
    ],
  });
  const [widthText, heightText] = output.trim().split("x");
  const width = Number(widthText);
  const height = Number(heightText);
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  return { width, height };
}

function _encodeVideo({ rawDir, segments, videoPath }) {
  const resolvedFiles = segments.map((segment) => {
    const fileName = assertSafeName(segment.file, "segment file");
    const filePath = resolveWithinDir({
      baseDir: rawDir,
      parts: [fileName],
      label: "segment file",
    });
    assertSafeRealPath({
      baseDir: rawDir,
      targetPath: filePath,
      label: "segment file",
    });
    return filePath;
  });
  const segmentsWithSizes =
    segments.length > 1
      ? segments.map((segment, index) => {
          if (segment.viewport?.width > 0 && segment.viewport?.height > 0) {
            return segment;
          }
          const probed = probeVideoSize(resolvedFiles[index]);
          return probed ? { ...segment, viewport: probed } : segment;
        })
      : segments;
  const inputs = resolvedFiles.flatMap((filePath) => ["-i", filePath]);
  _runTool({
    name: "ffmpeg",
    args: [
      "-y",
      "-loglevel",
      "error",
      ...inputs,
      "-filter_complex",
      buildConcatFilter(segmentsWithSizes, FPS),
      "-map",
      "[v]",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "24",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      videoPath,
    ],
  });
}

function _grabFrame({ videoPath, seconds, framePath }) {
  _runTool({
    name: "ffmpeg",
    args: [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      seconds.toFixed(2),
      "-i",
      videoPath,
      "-frames:v",
      "1",
      "-q:v",
      "3",
      framePath,
    ],
  });
}

/**
 * Grabs one frame per time as `<prefix>-NN.jpg` and tiles them into a
 * sheet.
 */
function _grabFrameSheet({ videoPath, times, reviewDir, prefix, sheetName }) {
  if (!times.length) {
    return { frames: [], sheet: null };
  }
  const frames = times.map((seconds, index) => {
    const number = String(index + 1).padStart(2, "0");
    const framePath = join(reviewDir, `${prefix}-${number}.jpg`);
    _grabFrame({ videoPath, seconds, framePath });
    return { seconds, path: framePath };
  });
  const rows = Math.ceil(frames.length / SHEET_COLUMNS);
  const sheet = join(reviewDir, sheetName);
  _runTool({
    name: "ffmpeg",
    args: [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      "-pattern_type",
      "glob",
      "-i",
      join(reviewDir, `${prefix}-*.jpg`),
      "-vf",
      `scale=640:-1,tile=${SHEET_COLUMNS}x${rows}:padding=6:color=white`,
      "-frames:v",
      "1",
      sheet,
    ],
  });
  return { frames, sheet };
}

function _extractReviewFrames({ videoPath, cues, segments, reviewDir }) {
  mkdirSync(reviewDir, { recursive: true });
  const captionFrames = _grabFrameSheet({
    videoPath,
    times: getReviewFrameTimes(cues, probeDurationSeconds(videoPath)),
    reviewDir,
    prefix: "frame",
    sheetName: "contact-sheet.jpg",
  });
  const clickFrames = _grabFrameSheet({
    videoPath,
    times: getClickFrameTimes(segments, CLICK_PEAK_SECONDS, FPS),
    reviewDir,
    prefix: "click",
    sheetName: "clicks-sheet.jpg",
  });
  return {
    contactSheet: captionFrames.sheet,
    clicksSheet: clickFrames.sheet,
    clickCount: clickFrames.frames.length,
  };
}

function _assertEntryKind({ stat, expectedKind, path, role }) {
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to operate on symlink ${role} "${path}".`);
  }
  if (expectedKind === "file" && !stat.isFile()) {
    throw new Error(
      `Expected ${role} "${path}" to be a regular file, found another entry type.`,
    );
  }
  if (expectedKind === "directory" && !stat.isDirectory()) {
    throw new Error(
      `Expected ${role} "${path}" to be a directory, found another entry type.`,
    );
  }
}

function _validateCommitOperations({ baseDir, operations }) {
  for (const op of operations) {
    const sourceStat = lstatSync(op.sourcePath);
    _assertEntryKind({
      stat: sourceStat,
      expectedKind: op.expectedKind,
      path: op.sourcePath,
      role: "staged source",
    });
    assertSafeRealPath({
      baseDir,
      targetPath: op.targetPath,
      label: op.label ?? "output path",
    });
    const parentDir = dirname(op.targetPath);
    if (_lstatOrNull(parentDir)) {
      accessSync(parentDir, constants.W_OK);
    }
    const targetStat = _lstatOrNull(op.targetPath);
    if (targetStat) {
      _assertEntryKind({
        stat: targetStat,
        expectedKind: op.expectedKind,
        path: op.targetPath,
        role: "target path",
      });
    }
  }
}

/**
 * Promotes a batch of staged files and directories into `baseDir` as one
 * rollback-safe transaction. Validates every source, target kind, symlink
 * boundary, and writable parent before mutating anything; backs up every
 * existing target before placing any new output, and rolls back all swaps if
 * any rename fails. When rollback itself fails, records every target still
 * unrecovered on the thrown error, plus `backupDir` when it still holds a
 * backup, so callers preserve it.
 */
export function commitPaths({
  baseDir,
  operations,
  backupDir,
  rename = renameSync,
}) {
  _validateCommitOperations({ baseDir, operations });
  const backups = [];
  const promoted = [];
  try {
    for (const [index, op] of operations.entries()) {
      mkdirSync(dirname(op.targetPath), { recursive: true });
      assertSafeRealPath({
        baseDir,
        targetPath: op.targetPath,
        label: op.label ?? "output path",
      });
      if (_lstatOrNull(op.targetPath)) {
        const backupPath = join(backupDir, `backup-${index}`);
        rename(op.targetPath, backupPath);
        backups.push({ targetPath: op.targetPath, backupPath });
      }
    }
    for (const op of operations) {
      rename(op.sourcePath, op.targetPath);
      promoted.push(op);
    }
  } catch (error) {
    const unrecoveredTargets = new Set();
    let hasRetainedBackups = false;
    for (const op of [...promoted].reverse()) {
      try {
        rename(op.targetPath, op.sourcePath);
      } catch {
        unrecoveredTargets.add(op.targetPath);
      }
    }
    for (const entry of [...backups].reverse()) {
      try {
        rename(entry.backupPath, entry.targetPath);
        // The restore replaced whatever a failed reversal left behind.
        unrecoveredTargets.delete(entry.targetPath);
      } catch {
        unrecoveredTargets.add(entry.targetPath);
        hasRetainedBackups = true;
      }
    }
    error.rollbackFailed = unrecoveredTargets.size > 0;
    if (error.rollbackFailed) {
      error.unrecoveredTargets = [...unrecoveredTargets];
      error.message = `${error.message} Rollback failed for ${error.unrecoveredTargets.join(", ")}.`;
    }
    if (hasRetainedBackups) {
      error.backupDir = backupDir;
      error.message = `${error.message} Backup files were preserved in "${backupDir}".`;
    }
    throw error;
  }
}

function _buildInStage({
  stageDir,
  rawDir,
  safeName,
  segments,
  withReviewFrames,
}) {
  const videoPath = join(stageDir, `${safeName}.mp4`);
  const srtPath = join(stageDir, `${safeName}.srt`);
  _encodeVideo({ rawDir, segments, videoPath });
  const cues = createCuesFromSegments(segments, FPS);
  writeFileSync(srtPath, buildSrt(cues));
  const reviewDir = join(stageDir, "review", safeName);
  const review = withReviewFrames
    ? _extractReviewFrames({ videoPath, cues, segments, reviewDir })
    : null;
  return { videoPath, srtPath, reviewDir, cues, review };
}

/**
 * Builds `<name>.mp4`, `<name>.srt` and `review/<name>/` in `outDir` from the
 * segments recorded into `rawDir`. Stages every output in a temporary sibling
 * directory and promotes all targets (plus any `extraOperations`) in one
 * rollback-safe transaction.
 */
export function buildVideo({
  outDir,
  rawDir,
  name,
  segments,
  withReviewFrames = true,
  extraOperations = [],
  rename = renameSync,
  removeStageDir = tryRemoveStageDir,
}) {
  const safeName = assertSafeName(name, "video name");
  const finalVideoPath = resolveWithinDir({
    baseDir: outDir,
    parts: [`${safeName}.mp4`],
    label: "video path",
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
  const hadPriorVideo = isExistingRegularFile(finalVideoPath);
  let stageDir = null;
  let committed = false;
  let preserveStageDir = false;
  try {
    stageDir = mkdtempSync(join(outDir, ".vc-build-"));
    const staged = _buildInStage({
      stageDir,
      rawDir,
      safeName,
      segments,
      withReviewFrames,
    });
    const durationSeconds = probeDurationSeconds(staged.videoPath);
    const sizeBytes = statSync(staged.videoPath).size;
    const operations = [
      {
        sourcePath: staged.videoPath,
        targetPath: finalVideoPath,
        expectedKind: "file",
        label: "video path",
      },
      {
        sourcePath: staged.srtPath,
        targetPath: finalSrtPath,
        expectedKind: "file",
        label: "SRT path",
      },
      ...(staged.review
        ? [
            {
              sourcePath: staged.reviewDir,
              targetPath: finalReviewDir,
              expectedKind: "directory",
              label: "review directory",
            },
          ]
        : []),
      ...extraOperations,
    ];
    commitPaths({
      baseDir: outDir,
      operations,
      backupDir: stageDir,
      rename,
    });
    committed = true;
    const cleanupWarnings = [];
    const cleanupError = removeStageDir(stageDir);
    if (cleanupError) {
      cleanupWarnings.push({
        dir: stageDir,
        message: cleanupError.message ?? String(cleanupError),
      });
    }
    return {
      videoPath: finalVideoPath,
      srtPath: finalSrtPath,
      durationSeconds,
      sizeBytes,
      cueCount: staged.cues.length,
      shortCues: findShortCues(staged.cues, MIN_CAPTION_SECONDS),
      cleanupWarnings,
      review: staged.review
        ? {
            contactSheet: staged.review.contactSheet
              ? join(finalReviewDir, "contact-sheet.jpg")
              : null,
            clicksSheet: staged.review.clicksSheet
              ? join(finalReviewDir, "clicks-sheet.jpg")
              : null,
            clickCount: staged.review.clickCount,
          }
        : null,
    };
  } catch (error) {
    if (error.rollbackFailed) {
      preserveStageDir = Boolean(error.backupDir);
      error.priorVideoUntouched = false;
    } else if (hadPriorVideo && !committed) {
      error.priorVideoUntouched = true;
      error.staleVideoPath = finalVideoPath;
    } else {
      error.priorVideoUntouched = false;
    }
    if (stageDir && !preserveStageDir) {
      const cleanupError = removeStageDir(stageDir);
      if (cleanupError) {
        error.leftoverStageDirs = [
          ...(error.leftoverStageDirs ?? []),
          stageDir,
        ];
      }
    }
    throw error;
  }
}

/** Prints where the outputs are, and warns about captions too short to read. */
export function printBuildSummary(mode, result) {
  const sizeMb = (result.sizeBytes / 1_048_576).toFixed(1);
  const seconds = result.durationSeconds.toFixed(1);
  console.log(`\nVideo:   ${result.videoPath}`);
  console.log(
    `Mode:    ${mode}, ${seconds} s, ${sizeMb} MB, ${result.cueCount} captions`,
  );
  console.log(`SRT:     ${result.srtPath}`);
  if (result.review) {
    console.log(`Review:  ${result.review.contactSheet}`);
    if (result.review.clicksSheet) {
      const count = result.review.clickCount;
      console.log(`Clicks:  ${result.review.clicksSheet} (${count})`);
    }
  }
  result.shortCues.forEach((cue) => {
    const shown = (cue.end - cue.start).toFixed(1);
    console.warn(
      `Warning: caption on screen ${shown} s, under ${MIN_CAPTION_SECONDS} s: "${cue.text}"`,
    );
  });
  result.cleanupWarnings?.forEach(({ dir, message }) => {
    console.warn(
      `Warning: new outputs were written, but temporary staging directory "${dir}" could not be removed (${message}). Remove it manually.`,
    );
  });
}
