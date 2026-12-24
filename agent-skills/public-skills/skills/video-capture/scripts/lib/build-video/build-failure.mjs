// What a failed build or capture tells the user: whether the earlier video
// survived, and what is left to recover by hand.
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";

const BUILD_SCRIPT = fileURLToPath(new URL("../../build.mjs", import.meta.url));

/**
 * Returns `thrown` when it is an Error that accepts new properties. Anything
 * else (null, a string, a frozen Error) is wrapped in a new Error, so callers
 * can record recovery details on whatever a scene throws.
 */
export function makeWritableErrorFromThrownValue(thrown) {
  if (thrown instanceof Error && Object.isExtensible(thrown)) {
    return thrown;
  }
  const message = typeof thrown === "string" ? thrown : inspect(thrown);
  return new Error(message, { cause: thrown });
}

/**
 * Records on `error` that the earlier video at `priorVideoPath` was left
 * alone, so the failure message can say so. Does nothing when there was no
 * earlier video, or when `buildVideo` already recorded what happened to it.
 */
export function recordPriorVideoUntouched({ error, priorVideoPath }) {
  if (priorVideoPath && error.priorVideoUntouched === undefined) {
    error.priorVideoUntouched = true;
    error.staleVideoPath = priorVideoPath;
  }
}

function _getRollbackNote(error) {
  const targets = error.unrecoveredTargets?.length
    ? ` (${error.unrecoveredTargets.join(", ")})`
    : "";
  const backups = error.backupDir
    ? `backup files were kept in ${error.backupDir}`
    : "there was no earlier version to restore";
  return `Recovery: rollback failed${targets}; ${backups}.`;
}

/** Quotes an argument so a shell expands nothing in it, not even a `$`. */
function _quoteForShell(argument) {
  return `'${argument.replaceAll("'", String.raw`'\''`)}'`;
}

/** Says how to build the recording kept in `<stage>/raw/<video name>/`. */
function _getKeptRecordingNote(keptRawDir) {
  const stageDir = dirname(dirname(keptRawDir));
  const args = [BUILD_SCRIPT, stageDir, basename(keptRawDir)];
  return [
    "Recovery: the recording was kept. Once the cause is fixed, build it into its own folder with:",
    `  node ${args.map(_quoteForShell).join(" ")}`,
  ].join("\n");
}

function _getLeftoverStageDirsNote(stageDirs) {
  const noun = stageDirs.length === 1 ? "directory" : "directories";
  return `Note: temporary staging ${noun} ${stageDirs.join(", ")} could not be removed automatically.`;
}

/**
 * Formats the message a failed `build.mjs` or `capture.mjs` run prints: the
 * error, then notes on the earlier video, a failed rollback, a recording that
 * can still be built, and any staging directory left behind.
 */
export function formatBuildFailure(error) {
  const notes = [
    error?.priorVideoUntouched && error?.staleVideoPath
      ? `Note: existing ${error.staleVideoPath} is from an earlier run and was left untouched.`
      : null,
    error?.rollbackFailed ? _getRollbackNote(error) : null,
    error?.keptRawDir ? _getKeptRecordingNote(error.keptRawDir) : null,
    error?.leftoverStageDirs?.length && !error?.backupDir
      ? _getLeftoverStageDirsNote(error.leftoverStageDirs)
      : null,
  ].filter(Boolean);
  const failure = `\nNo video was built. ${error?.stack ?? error}`;
  return [failure, ...notes].join("\n");
}
