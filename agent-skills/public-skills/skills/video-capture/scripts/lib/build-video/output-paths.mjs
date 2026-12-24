import { isExistingRegularFile } from "../file-checks.mjs";
import { getPathWithinDir } from "../paths.mjs";

/**
 * Returns where a video's outputs live in `outDir`: its mp4, SRT, review
 * folder and raw recordings. `capture.mjs`, `build.mjs` and `buildVideo` all
 * take their paths from here, so a rebuild finds what a capture wrote.
 */
export function getOutputPathsFromVideoName({ outDir, videoName }) {
  return {
    videoPath: getPathWithinDir({
      baseDir: outDir,
      parts: [`${videoName}.mp4`],
      label: "video path",
    }),
    srtPath: getPathWithinDir({
      baseDir: outDir,
      parts: [`${videoName}.srt`],
      label: "SRT path",
    }),
    reviewDir: getPathWithinDir({
      baseDir: outDir,
      parts: ["review", videoName],
      label: "review directory",
    }),
    rawDir: getPathWithinDir({
      baseDir: outDir,
      parts: ["raw", videoName],
      label: "raw directory",
    }),
  };
}

/**
 * Returns the path of the mp4 an earlier run left for this video, or null.
 * `capture.mjs`, `build.mjs` and `buildVideo` look it up before they write
 * anything, to tell the user after a failure that it is stale.
 */
export function getPriorVideoPathFromVideoName({ outDir, videoName }) {
  const { videoPath } = getOutputPathsFromVideoName({ outDir, videoName });
  return isExistingRegularFile(videoPath) ? videoPath : null;
}
