import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { assertSafeName } from "../paths.mjs";
import {
  buildSrt,
  createCuesFromSegments,
  findShortCues,
} from "../timeline.mjs";
import { MIN_CAPTION_SECONDS } from "./build-summary.mjs";
import { commitPaths } from "./commit-paths.mjs";
import { clampTrimsToRecordings, encodeVideo } from "./encode-video.mjs";
import { probeDurationSeconds, probeVideoSize } from "./media-tools.mjs";
import {
  getOutputPathsFromVideoName,
  getPriorVideoPathFromVideoName,
} from "./output-paths.mjs";
import { extractReviewFrames } from "./review-frames.mjs";
import {
  cleanUpAfterFailure,
  cleanUpAfterSuccess,
  tryRemoveStageDir,
} from "./stage-dir.mjs";

const FPS = 25;

/**
 * Returns the encoded video's length in seconds. Throws when it has no video
 * stream or no length, so an empty encode never replaces an earlier video.
 */
function _getPlayableDuration(videoPath) {
  const durationSeconds = probeDurationSeconds(videoPath);
  const isPlayable =
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0 &&
    probeVideoSize(videoPath) !== null;
  if (!isPlayable) {
    throw new Error(
      "The encoded video has nothing to play. Check the segments' trims.",
    );
  }
  return durationSeconds;
}

function _buildInStage({
  stageDir,
  rawDir,
  videoName,
  segments: recordedSegments,
  withReviewFrames,
}) {
  const { videoPath, srtPath, reviewDir } = getOutputPathsFromVideoName({
    outDir: stageDir,
    videoName,
  });
  const segments = clampTrimsToRecordings({
    rawDir,
    segments: recordedSegments,
  });
  encodeVideo({ rawDir, segments, videoPath, fps: FPS });
  const durationSeconds = _getPlayableDuration(videoPath);
  const cues = createCuesFromSegments(segments, FPS);
  writeFileSync(srtPath, buildSrt(cues));
  const review = withReviewFrames
    ? extractReviewFrames({ videoPath, cues, segments, reviewDir, fps: FPS })
    : null;
  return {
    videoPath,
    srtPath,
    reviewDir,
    cues,
    review,
    durationSeconds,
    sizeBytes: statSync(videoPath).size,
  };
}

function _buildCommitOperations({ staged, outputPaths }) {
  return [
    {
      sourcePath: staged.videoPath,
      targetPath: outputPaths.videoPath,
      expectedKind: "file",
      label: "video path",
    },
    {
      sourcePath: staged.srtPath,
      targetPath: outputPaths.srtPath,
      expectedKind: "file",
      label: "SRT path",
    },
    {
      // Without new frames, the earlier video's must not stay beside this one.
      sourcePath: staged.review ? staged.reviewDir : null,
      targetPath: outputPaths.reviewDir,
      expectedKind: "directory",
      label: "review directory",
    },
  ];
}

/** Points a staged review sheet at the review folder it was moved to. */
function _buildFinalSheetPath({ stagedSheet, reviewDir }) {
  return stagedSheet ? join(reviewDir, basename(stagedSheet)) : null;
}

function _buildResult({ staged, outputPaths, cleanupWarnings }) {
  const { review } = staged;
  const { reviewDir } = outputPaths;
  return {
    videoPath: outputPaths.videoPath,
    srtPath: outputPaths.srtPath,
    durationSeconds: staged.durationSeconds,
    sizeBytes: staged.sizeBytes,
    cueCount: staged.cues.length,
    shortCues: findShortCues(staged.cues, MIN_CAPTION_SECONDS),
    cleanupWarnings,
    review: review
      ? {
          contactSheet: _buildFinalSheetPath({
            stagedSheet: review.contactSheet,
            reviewDir,
          }),
          clicksSheet: _buildFinalSheetPath({
            stagedSheet: review.clicksSheet,
            reviewDir,
          }),
          clickCount: review.clickCount,
        }
      : null,
  };
}

/** Records on `error` whether the earlier video is still the one on disk. */
function _recordBuildFailure({ error, priorVideoPath, isCommitted }) {
  error.priorVideoUntouched = Boolean(
    priorVideoPath && !isCommitted && !error.rollbackFailed,
  );
  if (error.priorVideoUntouched) {
    error.staleVideoPath = priorVideoPath;
  }
}

/**
 * Turns the segments recorded into `rawDir` into the deliverables in `outDir`:
 * `<name>.mp4`, a `<name>.srt` sidecar, and `review/<name>/` frames an agent
 * can check in one look. Without `withReviewFrames` it removes the earlier
 * video's frames instead. `capture.mjs` calls it after recording, and
 * `build.mjs` to rebuild after a trim is edited.
 *
 * The outputs, plus any `extraOperations`, replace the earlier ones together
 * or not at all. A failure is thrown with `priorVideoUntouched` set.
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
  const videoName = assertSafeName(name, "video name");
  const outputPaths = getOutputPathsFromVideoName({ outDir, videoName });
  mkdirSync(outDir, { recursive: true });
  const priorVideoPath = getPriorVideoPathFromVideoName({ outDir, videoName });
  let stageDir = null;
  let isCommitted = false;
  try {
    stageDir = mkdtempSync(join(outDir, ".vc-build-"));
    const staged = _buildInStage({
      stageDir,
      rawDir,
      videoName,
      segments,
      withReviewFrames,
    });
    commitPaths({
      baseDir: outDir,
      operations: [
        ..._buildCommitOperations({ staged, outputPaths }),
        ...extraOperations,
      ],
      backupDir: stageDir,
      rename,
    });
    isCommitted = true;
    const cleanupWarnings = cleanUpAfterSuccess({ stageDir, removeStageDir });
    return _buildResult({ staged, outputPaths, cleanupWarnings });
  } catch (error) {
    _recordBuildFailure({ error, priorVideoPath, isCommitted });
    // After a failed rollback the stage may hold the only copy of a backup.
    const holdsBackups = error.rollbackFailed && error.backupDir;
    if (stageDir && !holdsBackups) {
      cleanUpAfterFailure({ error, stageDir, removeStageDir });
    }
    throw error;
  }
}
