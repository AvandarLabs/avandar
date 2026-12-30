// Runs ffmpeg and ffprobe for the build, and reads facts about video files.
import { execFileSync } from "node:child_process";

function _getTool(name) {
  return process.env[name.toUpperCase()] ?? name;
}

/**
 * Runs `ffmpeg` or `ffprobe` and returns what it printed. The build's encode
 * and review-frame steps go through this, so the `FFMPEG` and `FFPROBE`
 * environment variables choose the binary everywhere.
 */
export function runTool({ name, args }) {
  return execFileSync(_getTool(name), args, {
    stdio: ["ignore", "pipe", "inherit"],
  }).toString();
}

/** Reads an mp4's duration in seconds with ffprobe. */
export function probeDurationSeconds(videoPath) {
  const output = runTool({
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

/**
 * Reads a video file's `{ width, height }` in pixels, or null when ffprobe
 * reports none. Use it when a recording's size was not logged, for example in
 * a segments manifest that has no viewports.
 */
export function probeVideoSize(videoPath) {
  const output = runTool({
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
  return Number.isFinite(width) && Number.isFinite(height)
    ? { width, height }
    : null;
}
