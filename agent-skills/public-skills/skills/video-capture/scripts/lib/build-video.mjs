// Turns recorded segments into the deliverables: an H.264 mp4 with
// faststart, an SRT sidecar, and review frames: one per caption and one per
// click, each set tiled into a sheet an agent can read in one look.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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

function _encodeVideo({ rawDir, segments, videoPath }) {
  const inputs = segments.flatMap((segment) => [
    "-i",
    join(rawDir, segment.file),
  ]);
  _runTool({
    name: "ffmpeg",
    args: [
      "-y",
      "-loglevel",
      "error",
      ...inputs,
      "-filter_complex",
      buildConcatFilter(segments, FPS),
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
  rmSync(reviewDir, { recursive: true, force: true });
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

/**
 * Builds `<name>.mp4`, `<name>.srt` and `review/<name>/` in `outDir` from the
 * segments recorded into `rawDir`. Returns paths, stats, and the captions too
 * short to read, for the summary.
 */
export function buildVideo({
  outDir,
  rawDir,
  name,
  segments,
  withReviewFrames = true,
}) {
  const videoPath = join(outDir, `${name}.mp4`);
  const srtPath = join(outDir, `${name}.srt`);
  _encodeVideo({ rawDir, segments, videoPath });
  const cues = createCuesFromSegments(segments);
  writeFileSync(srtPath, buildSrt(cues));
  const review = withReviewFrames
    ? _extractReviewFrames({
        videoPath,
        cues,
        segments,
        reviewDir: join(outDir, "review", name),
      })
    : null;
  return {
    videoPath,
    srtPath,
    durationSeconds: probeDurationSeconds(videoPath),
    sizeBytes: statSync(videoPath).size,
    cueCount: cues.length,
    shortCues: findShortCues(cues, MIN_CAPTION_SECONDS),
    review,
  };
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
}
