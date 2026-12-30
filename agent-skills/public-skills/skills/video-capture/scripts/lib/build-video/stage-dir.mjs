// Removes the temporary staging directories builds and captures write into.
import { rmSync } from "node:fs";

/**
 * Removes a staging directory and returns the error instead of throwing, or
 * null when it is gone. Use it for cleanup that must not hide a build error
 * or fail a build whose outputs are already in place.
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
 * Removes the staging directory of a build that succeeded. Returns the
 * warnings to add to the build result's `cleanupWarnings`: one when the
 * directory could not be removed, otherwise none.
 */
export function cleanUpAfterSuccess({
  stageDir,
  removeStageDir = tryRemoveStageDir,
}) {
  const cleanupError = removeStageDir(stageDir);
  return cleanupError
    ? [{ dir: stageDir, message: cleanupError.message ?? String(cleanupError) }]
    : [];
}

/**
 * Removes the staging directory of a build that failed with `error`. A
 * directory that could not be removed is listed on the error's
 * `leftoverStageDirs`, so the failure message can name it.
 */
export function cleanUpAfterFailure({
  error,
  stageDir,
  removeStageDir = tryRemoveStageDir,
}) {
  if (removeStageDir(stageDir)) {
    error.leftoverStageDirs = [...(error.leftoverStageDirs ?? []), stageDir];
  }
}
