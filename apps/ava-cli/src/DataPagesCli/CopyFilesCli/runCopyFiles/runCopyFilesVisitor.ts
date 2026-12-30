import {
  deleteAllFiles,
  describeBucketFile,
  flattenBucketFiles,
  NEXT_STEPS,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFilesHelpers";
import { MAX_PARALLEL_CALLS } from "@ava-cli/DataPagesCli/CopyFilesCli/limitParallel/limitParallel";
import { isDefined, prop } from "@avandar/utils";
import type { FilesFolder } from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type {
  MissingFilesList,
  PublishedFilesStore,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import type {
  Bucket,
  Folders,
  PageFile,
  Problem,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFilesHelpers";

type CheckFolderAccessOptions = Readonly<{
  store: PublishedFilesStore;
  bucket: Bucket;
  folder: FilesFolder;
  path: string;
  mustOpen: boolean;
}>;

async function _mapInParallel<Item, Result>(
  options: Readonly<{
    items: readonly Item[];
    run: (item: Item) => Promise<Result>;
  }>,
): Promise<Result[]> {
  const { items, run } = options;
  const results: Result[] = [];
  for (let start = 0; start < items.length; start += MAX_PARALLEL_CALLS) {
    const group = items.slice(start, start + MAX_PARALLEL_CALLS);
    results.push(...(await Promise.all(group.map(run))));
  }
  return results;
}

async function _checkFolderAccess(
  options: CheckFolderAccessOptions,
): Promise<Problem | undefined> {
  const { bucket, folder, mustOpen, path, store } = options;
  try {
    const canOpen = await store.canVisitorOpen({ bucket, folder, path });
    if (canOpen === mustOpen) {
      return undefined;
    }
  } catch (error: unknown) {
    return {
      line: error instanceof Error ? error.message : String(error),
      nextStep: NEXT_STEPS.checkFailed,
    };
  }
  return {
    line: `A visitor ${mustOpen ? "cannot" : "can"} open ${folder}/${path}`,
    nextStep: mustOpen ? NEXT_STEPS.cannotOpen : NEXT_STEPS.canOpenClosed,
  };
}

/** Opens every public file as a visitor, in both folders. */
export async function checkFilesAsVisitor(
  options: Readonly<{
    folders: Folders;
    openFolder: FilesFolder;
    files: readonly PageFile[];
  }>,
): Promise<Readonly<{ numOpened: number; problems: Problem[] }>> {
  const { files, folders, openFolder } = options;
  const { sourceFolder, store, targetFolder } = folders;
  const closedFolder =
    openFolder === sourceFolder ? targetFolder : sourceFolder;
  const results = await _mapInParallel({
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

/** Formats a page file for visitor-check diagnostics. */
export { describeBucketFile };

/** Options for pruning outdated target-folder copies. */
export type PruneOutdatedOptions = Readonly<{
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  busyPageIds: ReadonlySet<string>;
  hasProblems: boolean;
  writeLine: (text: string) => void;
}>;

/** Removes outdated target copies when no problems block deletion. */
export async function pruneOutdatedCopies(
  options: PruneOutdatedOptions,
): Promise<Problem[]> {
  const { busyPageIds, files, folders, hasProblems, isDryRun, writeLine } =
    options;
  const publishedNow = new Set(files.map(describeBucketFile));
  const outdated = flattenBucketFiles(folders.targets).filter((file) => {
    return (
      !publishedNow.has(describeBucketFile(file)) &&
      !busyPageIds.has(file.path.split("/")[0] ?? "")
    );
  });
  if (isDryRun) {
    outdated.forEach((file) => {
      writeLine(`Would delete an outdated copy: ${describeBucketFile(file)}`);
    });
    return [];
  }
  if (hasProblems) {
    if (outdated.length > 0) {
      writeLine(
        `Outdated copies kept for now: ${outdated.length}. Not every file ` +
          "is copied and compared.",
      );
    }
    return [];
  }
  const result = await deleteAllFiles({
    store: folders.store,
    folder: folders.targetFolder,
    files: outdated,
  });
  result.deleted.forEach((file) => {
    writeLine(`Deleted an outdated copy: ${describeBucketFile(file)}`);
  });
  return result.problems;
}

/** Options for checking files missing from both folders. */
export type CheckMissingOptions = Readonly<{
  files: readonly PageFile[];
  isDatabaseChanged: boolean;
  isDryRun: boolean;
  openFolder: FilesFolder;
  missingFilesList: MissingFilesList;
  writeLine: (text: string) => void;
}>;

/** Reports files absent from both folders and updates the pre-change list. */
export async function checkMissingFiles(
  options: CheckMissingOptions,
): Promise<Readonly<{ missing: PageFile[]; problems: Problem[] }>> {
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
  const missingLines = missing.map(describeBucketFile);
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
