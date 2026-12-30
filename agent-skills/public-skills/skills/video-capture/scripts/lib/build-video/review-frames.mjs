import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { getClickFrameTimes, getReviewFrameTimes } from "../timeline.mjs";
import { probeDurationSeconds, runTool } from "./media-tools.mjs";

const SHEET_COLUMNS = 3;

/** Seconds after a click when its effect is at its largest. */
const CLICK_PEAK_SECONDS = 0.2;

function _grabFrame({ videoPath, seconds, framePath }) {
  runTool({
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

/** Grabs one `<prefix>-NN.jpg` frame per time and tiles them into a sheet. */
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
  runTool({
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

/**
 * Writes the frames an agent checks before delivering a video into
 * `reviewDir`: one per caption and one per click, each set tiled into a sheet.
 * Returns the sheet paths (null when a set is empty) and the click count, for
 * `buildVideo` to report.
 */
export function extractReviewFrames({
  videoPath,
  cues,
  segments,
  reviewDir,
  fps,
}) {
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
    times: getClickFrameTimes(segments, CLICK_PEAK_SECONDS, fps),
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
