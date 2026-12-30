import { RunCopyFilesHelpers } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesHelpers";
import { isDefined, prop } from "@avandar/utils";
import type {
  Bucket,
  FilesFolder,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";
import type {
  MissingFilesList,
  PublishedFilesStore,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import type {
  Folders,
  PageFile,
  Problem,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesHelpers";

type CheckFolderAccessOptions = {
  store: PublishedFilesStore;
  bucket: Bucket;
  folder: FilesFolder;
  path: string;
  mustOpen: boolean;
};

/** No problem when the folder answers as it must. */
async function _checkFolderAccess(
  options: Readonly<CheckFolderAccessOptions>,
): Promise<Problem | undefined> {
  const { bucket, folder, mustOpen, path, store } = options;
  try {
    const canOpen = await store.canVisitorOpen({ bucket, folder, path });
    return canOpen === mustOpen
      ? undefined
      : {
          line: `A visitor ${mustOpen ? "cannot" : "can"} open ${folder}/${path}`,
          nextStep: mustOpen
            ? RunCopyFilesHelpers.NEXT_STEPS.cannotOpen
            : RunCopyFilesHelpers.NEXT_STEPS.canOpenClosed,
        };
  } catch (error: unknown) {
    return {
      line: error instanceof Error ? error.message : String(error),
      nextStep: RunCopyFilesHelpers.NEXT_STEPS.checkFailed,
    };
  }
}

/** Opens every public file as a visitor, in both folders. */
async function _checkFilesAsVisitor(
  options: Readonly<{
    folders: Readonly<Folders>;
    openFolder: FilesFolder;
    files: readonly PageFile[];
  }>,
): Promise<{ numOpened: number; problems: Problem[] }> {
  const { files, folders, openFolder } = options;
  const { sourceFolder, store, targetFolder } = folders;
  const closedFolder =
    openFolder === sourceFolder ? targetFolder : sourceFolder;
  const results = await RunCopyFilesHelpers.mapInParallel({
    items: files,
    run: async ({ bucket, path }) => {
      const [open, closed] = await Promise.all([
        _checkFolderAccess({
          store,
          bucket,
          folder: openFolder,
          path,
          mustOpen: true,
        }),
        _checkFolderAccess({
          store,
          bucket,
          folder: closedFolder,
          path,
          mustOpen: false,
        }),
      ]);
      return {
        isOpened: open === undefined,
        problems: [open, closed].filter(isDefined),
      };
    },
  });
  return {
    numOpened: results.filter(prop("isOpened")).length,
    problems: results.flatMap(prop("problems")),
  };
}

/** Options for pruning outdated target-folder copies. */
export type PruneOutdatedOptions = {
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  busyPageIds: ReadonlySet<string>;
  hasProblems: boolean;
  writeLine: (text: string) => void;
};

/** Removes outdated target copies when no problems block deletion. */
async function _pruneOutdatedCopies(
  options: Readonly<PruneOutdatedOptions>,
): Promise<Problem[]> {
  const { busyPageIds, files, folders, hasProblems, isDryRun, writeLine } =
    options;
  const publishedNow = new Set(
    files.map(RunCopyFilesHelpers.describeBucketFile),
  );
  const outdated = RunCopyFilesHelpers.flattenBucketFiles(
    folders.targets,
  ).filter((file) => {
    return (
      !publishedNow.has(RunCopyFilesHelpers.describeBucketFile(file)) &&
      !busyPageIds.has(file.path.split("/")[0] ?? "")
    );
  });
  if (isDryRun) {
    outdated.forEach((file) => {
      writeLine(
        `Would delete an outdated copy: ${RunCopyFilesHelpers.describeBucketFile(file)}`,
      );
    });
    return [];
  }
  // So far every problem is a copy or a compare that did not work out
  if (hasProblems) {
    if (outdated.length > 0) {
      writeLine(
        `Outdated copies kept for now: ${outdated.length}. Not every file ` +
          "is copied and compared.",
      );
    }
    return [];
  }
  const result = await RunCopyFilesHelpers.deleteAllFiles({
    store: folders.store,
    folder: folders.targetFolder,
    files: outdated,
  });
  result.deleted.forEach((file) => {
    writeLine(
      `Deleted an outdated copy: ${RunCopyFilesHelpers.describeBucketFile(file)}`,
    );
  });
  return result.problems;
}

/** Options for checking files missing from both folders. */
export type CheckMissingOptions = {
  files: readonly PageFile[];
  isDatabaseChanged: boolean;
  isDryRun: boolean;
  openFolder: FilesFolder;
  missingFilesList: MissingFilesList;
  writeLine: (text: string) => void;
};

/** Reports files absent from both folders and updates the pre-change list. */
async function _checkMissingFiles(
  options: Readonly<CheckMissingOptions>,
): Promise<{ missing: PageFile[]; problems: Problem[] }> {
  const {
    files,
    isDatabaseChanged,
    isDryRun,
    missingFilesList,
    openFolder,
    writeLine,
  } = options;
  const missing = files.filter((file) => {
    return !file.source && !file.target;
  });
  const missingLines = missing.map(RunCopyFilesHelpers.describeBucketFile);
  const missingBefore = isDatabaseChanged
    ? new Set(await missingFilesList.read())
    : new Set(missingLines);
  const problems: Problem[] = [];
  missingLines.forEach((line) => {
    if (missingBefore.has(line)) {
      writeLine(`Missing before the change, so it does not count: ${line}`);
    } else {
      problems.push({
        line: `Missing: ${line}`,
        nextStep:
          "publish that page again, or put the file back at the same path " +
          `under ${openFolder}/. Then run this again.`,
      });
    }
  });
  if (!isDatabaseChanged && !isDryRun) {
    await missingFilesList.write(missingLines);
  }
  return { missing, problems };
}

/** Visitor access, outdated-copy pruning, and missing-file checks. */
export const RunCopyFilesVisitor = {
  /** Opens each published file as an anonymous visitor and reports failures. */
  checkFilesAsVisitor: _checkFilesAsVisitor,
  /** Deletes stale target copies that no longer match the source folder. */
  pruneOutdatedCopies: _pruneOutdatedCopies,
  /** Checks for expected source files that are missing from storage. */
  checkMissingFiles: _checkMissingFiles,
};
