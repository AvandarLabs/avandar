import {
  assertSafeName,
  assertSafeRealPath,
  getPathWithinDir,
} from "../paths.mjs";
import { buildConcatFilter, clampSegmentsToDurations } from "../timeline.mjs";
import {
  probeDurationSeconds,
  probeVideoSize,
  runTool,
} from "./media-tools.mjs";

function _getSegmentPath({ rawDir, segment }) {
  const segmentPath = getPathWithinDir({
    baseDir: rawDir,
    parts: [assertSafeName(segment.file, "segment file")],
    label: "segment file",
  });
  return assertSafeRealPath({
    baseDir: rawDir,
    targetPath: segmentPath,
    label: "segment file",
  });
}

/**
 * Returns the segments with every trim inside its recording in `rawDir`.
 * `buildVideo` calls it first, so the encode, the SRT and the review frames
 * all work from trims the recordings can fill.
 */
export function clampTrimsToRecordings({ rawDir, segments }) {
  return clampSegmentsToDurations({
    segments,
    durations: segments.map((segment) => {
      return probeDurationSeconds(_getSegmentPath({ rawDir, segment }));
    }),
  });
}

function _addMissingViewport({ segment, segmentPath }) {
  if (segment.viewport?.width > 0 && segment.viewport?.height > 0) {
    return segment;
  }
  const viewport = probeVideoSize(segmentPath);
  return viewport ? { ...segment, viewport } : segment;
}

/**
 * Encodes the recorded segments in `rawDir` into one H.264 mp4 at `videoPath`,
 * trimmed and joined in order. `buildVideo` calls it with a staged path, so a
 * failed encode never touches an earlier video.
 */
export function encodeVideo({ rawDir, segments, videoPath, fps }) {
  const segmentPaths = segments.map((segment) => {
    return _getSegmentPath({ rawDir, segment });
  });
  // Sizes only matter when segments are joined, so one segment needs no probe.
  const sizedSegments =
    segments.length > 1
      ? segments.map((segment, index) => {
          return _addMissingViewport({
            segment,
            segmentPath: segmentPaths[index],
          });
        })
      : segments;
  runTool({
    name: "ffmpeg",
    args: [
      "-y",
      "-loglevel",
      "error",
      ...segmentPaths.flatMap((segmentPath) => ["-i", segmentPath]),
      "-filter_complex",
      buildConcatFilter(sizedSegments, fps),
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
