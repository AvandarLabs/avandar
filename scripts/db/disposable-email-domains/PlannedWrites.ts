import { renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { RefreshFailure } from "./RefreshFailure";

/** A file to write, and the text it should hold once written. */
export type PlannedWrite = {
  targetPath: string;
  fileContents: string;
};

/** A planned write together with the temporary file it is staged in. */
type StagedWrite = PlannedWrite & {
  stagedPath: string;
};

function _listOrNone(fileNames: readonly string[]): string {
  return fileNames.length === 0 ? "none" : fileNames.join(", ");
}

/** Writes every file under a temporary name, so no real file is cut short. */
function _stageWrites(
  options: Readonly<{
    writes: readonly PlannedWrite[];
    stagingDirectory: string;
  }>,
): StagedWrite[] {
  const stagedWrites = options.writes.map((write) => {
    return {
      ...write,
      stagedPath: join(
        options.stagingDirectory,
        `${basename(write.targetPath)}.tmp`,
      ),
    };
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

/**
 * Renames each staged file into place, in order. A failure removes the staged
 * files not yet moved, and its fix names the files already updated.
 */
function _renameStagedWrites(stagedWrites: readonly StagedWrite[]): string[] {
  const updatedFileNames: string[] = [];
  stagedWrites.forEach((stagedWrite, writeIndex) => {
    try {
      renameSync(stagedWrite.stagedPath, stagedWrite.targetPath);
    } catch (error) {
      stagedWrites.slice(writeIndex).forEach((remainingWrite) => {
        rmSync(remainingWrite.stagedPath, { force: true });
      });
      throw RefreshFailure.fromMessage({
        problem: `Could not update ${basename(stagedWrite.targetPath)}: ${RefreshFailure.getMessageFromError(error)}`,
        fix: `Already updated: ${_listOrNone(updatedFileNames)}. Run the command again to finish the update.`,
      });
    }
    updatedFileNames.push(basename(stagedWrite.targetPath));
  });
  return updatedFileNames;
}

function _applyInOrder(
  options: Readonly<{
    writes: readonly PlannedWrite[];
    stagingDirectory: string;
  }>,
): string[] {
  return _renameStagedWrites(_stageWrites(options));
}

/**
 * Writes planned files in the order given, and returns the file names it
 * updated. Each file is staged under a temporary name first, so an interrupted
 * write never leaves a cut-off file, and each rename moves a complete file into
 * place. Its only caller is `_applyRefreshPlan` in the refresh command.
 */
export const PlannedWrites = {
  /** Stages every write in `stagingDirectory`, then renames them in order. */
  applyInOrder: _applyInOrder,
};
