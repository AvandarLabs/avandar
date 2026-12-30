import {
  compareFiles,
  copyAndCompareFiles,
  deleteAllFiles,
  describeBucketFile,
  flattenBucketFiles,
  getPageFiles,
  listByPath,
  NEXT_STEPS,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFilesHelpers";
import {
  checkFilesAsVisitor,
  checkMissingFiles,
  pruneOutdatedCopies,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFilesVisitor";
import { prop } from "@avandar/utils";
import type {
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type {
  Bucket,
  Folders,
  PageFile,
  Problem,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFilesHelpers";

type FileLocation = Readonly<{
  bucket: Bucket;
  folder: FilesFolder;
  path: string;
}>;

/** Everything the command reads from and changes in Supabase. */
export type PublishedFilesStore = Readonly<{
  /** `openFolder` is the folder the database's access rules look at. */
  readPages: () => Promise<
    Readonly<{
      openFolder: FilesFolder;
      pages: readonly PublishedPage[];
      /** Pages with a publish or unpublish that has started. */
      busyPageIds: ReadonlySet<string>;
    }>
  >;
  listFiles: (
    options: Readonly<{ bucket: Bucket; folder: FilesFolder }>,
  ) => Promise<StoredFile[]>;
  copyFile: (
    options: Readonly<{ bucket: Bucket; from: string; to: string }>,
  ) => Promise<void>;
  /**
   * Returns what storage says it removed, and why it stopped, if it did. A
   * file that stays is not an error for storage.
   */
  deleteFiles: (
    options: Readonly<{ bucket: Bucket; paths: readonly string[] }>,
  ) => Promise<Readonly<{ removedPaths: readonly string[]; failure?: string }>>;
  /** A fingerprint of the whole content. */
  readHash: (location: FileLocation) => Promise<string>;
  /** Tries to open the file with the public key, as a visitor. */
  canVisitorOpen: (location: FileLocation) => Promise<boolean>;
}>;

/** Files that were already gone before the change, one line per file. */
export type MissingFilesList = Readonly<{
  read: () => Promise<readonly string[]>;
  write: (lines: readonly string[]) => Promise<void>;
}>;

type CopyFilesMode = "copy" | "reverse" | "cleanUp";

type CopyFilesOptions = Readonly<{
  mode: CopyFilesMode;
  isDryRun: boolean;
  store: PublishedFilesStore;
  missingFilesList: MissingFilesList;
  writeLine: (text: string) => void;
}>;

type SyncTargetOptions = Readonly<{
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  pagesCount: number;
  writeLine: (text: string) => void;
}>;

type FinalizeOptions = Readonly<{
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  missing: readonly PageFile[];
  openFolder: FilesFolder;
  problems: Problem[];
  writeLine: (text: string) => void;
}>;

type ApplyTargetSyncOptions = Readonly<{
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  toCopy: readonly PageFile[];
  writeLine: (text: string) => void;
}>;

async function _applyTargetSync(
  options: ApplyTargetSyncOptions,
): Promise<Problem[]> {
  const { folders, isDryRun, mode, toCopy, writeLine } = options;
  if (mode === "cleanUp") {
    return toCopy.map((file) => {
      return {
        line: `Not the same in ${folders.targetFolder}/: ${describeBucketFile(file)}`,
        nextStep: NEXT_STEPS.cleanUpDiffers,
      };
    });
  }
  if (!isDryRun) {
    return await copyAndCompareFiles({ folders, files: toCopy });
  }
  toCopy.forEach((file) => {
    writeLine(`Would copy ${describeBucketFile(file)}`);
  });
  return [];
}

async function _syncTargetFolder(
  options: SyncTargetOptions,
): Promise<Problem[]> {
  const { files, folders, isDryRun, mode, pagesCount, writeLine } = options;
  const inSource = files.filter((file) => {
    return file.source !== undefined;
  });
  const compared = await compareFiles({ folders, files: inSource });
  // Going back only adds files, because the old folder may be the only backup.
  const kept =
    mode === "reverse"
      ? compared.different.filter((file) => {
          return file.target !== undefined;
        })
      : [];
  const toCopy = compared.different.filter((file) => {
    return !kept.includes(file);
  });
  writeLine(
    `${pagesCount} published pages, ${files.length} files. ` +
      `${compared.same.length} are already the same in ` +
      `${folders.targetFolder}/, ${toCopy.length} to copy.`,
  );
  const syncProblems = await _applyTargetSync({
    mode,
    isDryRun,
    folders,
    toCopy,
    writeLine,
  });
  return [
    ...compared.problems,
    ...kept.map((file) => {
      return {
        line: `Not the same in ${folders.targetFolder}/: ${describeBucketFile(file)}`,
        nextStep: NEXT_STEPS.reverseDiffers,
      };
    }),
    ...syncProblems,
  ];
}

async function _cleanUpOldFolder(
  options: Readonly<{
    isDryRun: boolean;
    folders: Folders;
    writeLine: (text: string) => void;
  }>,
): Promise<Problem[]> {
  const { folders, isDryRun, writeLine } = options;
  const oldFiles = flattenBucketFiles(folders.sources);
  if (isDryRun) {
    writeLine(
      `Would delete ${oldFiles.length} files in ${folders.sourceFolder}/.`,
    );
    return [];
  }
  const result = await deleteAllFiles({
    store: folders.store,
    folder: folders.sourceFolder,
    files: oldFiles,
  });
  writeLine(
    `Deleted ${result.deleted.length} files in ${folders.sourceFolder}/.`,
  );
  return result.problems;
}

async function _finalizeCopyFiles(options: FinalizeOptions): Promise<0 | 1> {
  const {
    files,
    folders,
    isDryRun,
    missing,
    mode,
    openFolder,
    problems,
    writeLine,
  } = options;
  if (!isDryRun || mode === "cleanUp") {
    const publicFiles = files.filter((file) => {
      return file.bucket === "published" && !missing.includes(file);
    });
    const visitor = await checkFilesAsVisitor({
      folders,
      openFolder,
      files: publicFiles,
    });
    problems.push(...visitor.problems);
    writeLine(
      `Public files opened as a visitor: ${visitor.numOpened}. ` +
        "Files for a workspace only, compared but not opened: " +
        `${files.length - missing.length - publicFiles.length}.`,
    );
  }
  // The only step that deletes originals, so nothing may stand in the way
  if (mode === "cleanUp" && problems.length === 0) {
    problems.push(
      ...(await _cleanUpOldFolder({ isDryRun, folders, writeLine })),
    );
  }
  problems.forEach(({ line }) => {
    writeLine(line);
  });
  new Set(problems.map(prop("nextStep"))).forEach((nextStep) => {
    writeLine(`Next: ${nextStep}`);
  });
  if (problems.length > 0) {
    writeLine(`Problems: ${problems.length}. Do not continue.`);
    return 1;
  }
  writeLine(isDryRun ? "Nothing was changed." : "Everything is in place.");
  return 0;
}

type ExecuteCopyPlanOptions = Readonly<{
  options: CopyFilesOptions;
  folders: Folders;
  files: readonly PageFile[];
  pagesCount: number;
  busyPageIds: ReadonlySet<string>;
  openFolder: FilesFolder;
  isDatabaseChanged: boolean;
}>;

async function _executeCopyPlan(
  params: ExecuteCopyPlanOptions,
): Promise<0 | 1> {
  const { busyPageIds, files, folders, isDatabaseChanged, openFolder } = params;
  const { isDryRun, missingFilesList, mode, writeLine } = params.options;
  const problems = await _syncTargetFolder({
    mode,
    isDryRun,
    folders,
    files,
    pagesCount: params.pagesCount,
    writeLine,
  });
  // Only copying deletes outdated copies: going back deletes nothing.
  if (mode === "copy") {
    const pruneProblems = await pruneOutdatedCopies({
      isDryRun,
      folders,
      files,
      busyPageIds,
      hasProblems: problems.length > 0,
      writeLine,
    });
    problems.push(...pruneProblems);
  }
  const { missing, problems: missingProblems } = await checkMissingFiles({
    files,
    isDatabaseChanged,
    isDryRun,
    openFolder,
    missingFilesList,
    writeLine,
  });
  problems.push(...missingProblems);
  return await _finalizeCopyFiles({
    mode,
    isDryRun,
    folders,
    files,
    missing,
    openFolder,
    problems,
    writeLine,
  });
}

/**
 * Copies what every published page has published now from one folder to the
 * other, compares it, and opens public files as a visitor.
 *
 * @returns 0 when nothing stands in the way, otherwise 1.
 */
export async function runCopyFiles(options: CopyFilesOptions): Promise<0 | 1> {
  const { mode, store, writeLine } = options;
  const [sourceFolder, targetFolder]: [FilesFolder, FilesFolder] =
    mode === "reverse"
      ? ["data-pages", "dashboards"]
      : ["dashboards", "data-pages"];
  // Files before pages: the files of a page that is published meanwhile are
  // then not in the lists, instead of looking like files nobody needs.
  const [sources, targets] = await Promise.all([
    listByPath({ store, folder: sourceFolder }),
    listByPath({ store, folder: targetFolder }),
  ]);
  const { busyPageIds, openFolder, pages } = await store.readPages();
  const isDatabaseChanged = openFolder === targetFolder;
  if (mode === "cleanUp" && !isDatabaseChanged) {
    writeLine("The database still uses the old folder. Nothing was deleted.");
    writeLine("Next: run the clean-up after the database change.");
    return 1;
  }
  const folders: Folders = {
    store,
    sourceFolder,
    targetFolder,
    sources,
    targets,
  };
  return await _executeCopyPlan({
    options,
    folders,
    files: getPageFiles({ pages, sources, targets }),
    pagesCount: pages.length,
    busyPageIds,
    openFolder,
    isDatabaseChanged,
  });
}
