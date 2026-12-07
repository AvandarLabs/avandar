import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename } from "node:path";
import { RefreshFailure } from "../RefreshFailure/RefreshFailure";

/**
 * A file to write, and the text it should hold once written. A write may also
 * carry the fix to print if a later write fails after this one is in place.
 */
export type PlannedWrite = {
  targetPath: string;
  fileContents: string;
  fixIfLaterWriteFails?: string;
};

/** A planned write, plus the temporary file it is staged in. */
type StagedWrite = PlannedWrite & { stagedPath: string };

/** The text in a file, or undefined when the file does not exist. */
function _readTextIfPresent(filePath: string): string | undefined {
  if (!existsSync(filePath)) {
    return undefined;
  }
  return readFileSync(filePath, "utf8");
}

function _keepChangedWrites(
  options: Readonly<{ writes: readonly PlannedWrite[] }>,
): PlannedWrite[] {
  return options.writes.filter((write) => {
    return _readTextIfPresent(write.targetPath) !== write.fileContents;
  });
}

/** Stages each file as `<target>.tmp`, so no real file is cut short. */
function _stageWrites(
  options: Readonly<{ writes: readonly PlannedWrite[] }>,
): StagedWrite[] {
  const stagedWrites = options.writes.map((write) => {
    return { ...write, stagedPath: `${write.targetPath}.tmp` };
  });
  try {
    stagedWrites.forEach((stagedWrite) => {
      writeFileSync(stagedWrite.stagedPath, stagedWrite.fileContents);
    });
  } catch (error) {
    stagedWrites.forEach((stagedWrite) => {
      rmSync(stagedWrite.stagedPath, { force: true });
    });
    throw RefreshFailure.fromMessage({
      problem: `Could not write the new list files: ${RefreshFailure.getMessageFromError(error)}`,
      fix: "Nothing was written. Check that the list files are writable, then run the command again.",
    });
  }
  return stagedWrites;
}

/** The fix for a failed rename, given the writes that already completed. */
function _makeRenameFailureFix(
  options: Readonly<{ updatedWrites: readonly PlannedWrite[] }>,
): string {
  const plannedFix = options.updatedWrites.find((write) => {
    return write.fixIfLaterWriteFails !== undefined;
  })?.fixIfLaterWriteFails;
  if (plannedFix !== undefined) {
    return plannedFix;
  }
  if (options.updatedWrites.length === 0) {
    return "Nothing was updated. Run the command again.";
  }
  const updatedNames = options.updatedWrites.map((write) => {
    return basename(write.targetPath);
  });
  return `Already updated: ${updatedNames.join(", ")}. Run the command again to finish the update.`;
}

/**
 * Renames each staged file onto its target, in order. A failed rename removes
 * the staged files it has not moved yet, then stops with the fix for the writes
 * that already completed.
 */
function _renameStagedWrites(
  options: Readonly<{ stagedWrites: readonly StagedWrite[] }>,
): PlannedWrite[] {
  const updatedWrites: PlannedWrite[] = [];
  options.stagedWrites.forEach((stagedWrite, writeIndex) => {
    try {
      renameSync(stagedWrite.stagedPath, stagedWrite.targetPath);
    } catch (error) {
      options.stagedWrites.slice(writeIndex).forEach((remainingWrite) => {
        rmSync(remainingWrite.stagedPath, { force: true });
      });
      throw RefreshFailure.fromMessage({
        problem: `Could not update ${basename(stagedWrite.targetPath)}: ${RefreshFailure.getMessageFromError(error)}`,
        fix: _makeRenameFailureFix({ updatedWrites }),
      });
    }
    updatedWrites.push(stagedWrite);
  });
  return updatedWrites;
}

function _applyInOrder(
  options: Readonly<{ writes: readonly PlannedWrite[] }>,
): string[] {
  const stagedWrites = _stageWrites({ writes: options.writes });
  const updatedWrites = _renameStagedWrites({ stagedWrites });
  return updatedWrites.map((write) => {
    return basename(write.targetPath);
  });
}

/**
 * Applies the planned writes of a refresh without leaving a real file cut short
 * or half updated by a failure. Its only caller is `_applyRefreshPlan` in the
 * refresh command.
 */
export const PlannedWrites = {
  /** The writes whose target does not already hold the planned text. */
  keepChangedWrites: _keepChangedWrites,

  /**
   * Stages every write beside its target, renames the staged files in order,
   * and returns the names of the files it updated. A failed rename removes the
   * staged files it has not moved yet.
   */
  applyInOrder: _applyInOrder,
};
