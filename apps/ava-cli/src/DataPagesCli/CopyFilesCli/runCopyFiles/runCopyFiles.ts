import { RunCopyFilesHelpers } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesHelpers";
import { RunCopyFilesVisitor } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesVisitor";
import { prop, propIsDefined } from "@avandar/utils";
import type {
  Bucket,
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";
import type {
  Folders,
  PageFile,
  Problem,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesHelpers";

type FileLocation = {
  bucket: Bucket;
  folder: FilesFolder;
  path: string;
};

/** Everything the command reads from and changes in Supabase. */
export type PublishedFilesStore = {
  /** `openFolder` is the folder the database's access rules look at. */
  readPages: () => Promise<{
    openFolder: FilesFolder;
    pages: PublishedPage[];
    /** Pages with a publish or unpublish that has started. */
    busyPageIds: Set<string>;
  }>;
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
  ) => Promise<{ removedPaths: string[]; failure?: string }>;
  /** A fingerprint of the whole content. */
  readHash: (location: Readonly<FileLocation>) => Promise<string>;
  /** Tries to open the file with the public key, as a visitor. */
  canVisitorOpen: (location: Readonly<FileLocation>) => Promise<boolean>;
};

/** Files that were already gone before the change, one line per file. */
export type MissingFilesList = {
  read: () => Promise<string[]>;
  write: (lines: readonly string[]) => Promise<void>;
};

type CopyFilesMode = "copy" | "reverse" | "cleanUp";

type CopyFilesOptions = {
  mode: CopyFilesMode;
  isDryRun: boolean;
  store: PublishedFilesStore;
  missingFilesList: MissingFilesList;
  writeLine: (text: string) => void;
};

type SyncTargetOptions = {
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  pagesCount: number;
  writeLine: (text: string) => void;
};

type FinalizeOptions = {
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  files: readonly PageFile[];
  missing: readonly PageFile[];
  openFolder: FilesFolder;
  problems: readonly Problem[];
  writeLine: (text: string) => void;
};

type ApplyTargetSyncOptions = {
  mode: CopyFilesMode;
  isDryRun: boolean;
  folders: Folders;
  toCopy: readonly PageFile[];
  writeLine: (text: string) => void;
};

async function _applyTargetSync(
  options: Readonly<ApplyTargetSyncOptions>,
): Promise<Problem[]> {
  const { folders, isDryRun, mode, toCopy, writeLine } = options;
  if (mode === "cleanUp") {
    return toCopy.map((file) => {
      return {
        line: `Not the same in ${folders.targetFolder}/: ${RunCopyFilesHelpers.describeBucketFile(file)}`,
        nextStep: RunCopyFilesHelpers.NEXT_STEPS.cleanUpDiffers,
      };
    });
  }
  if (!isDryRun) {
    return await RunCopyFilesHelpers.copyAndCompareFiles({
      folders,
      files: toCopy,
    });
  }
  toCopy.forEach((file) => {
    writeLine(`Would copy ${RunCopyFilesHelpers.describeBucketFile(file)}`);
  });
  return [];
}

async function _syncTargetFolder(
  options: Readonly<SyncTargetOptions>,
): Promise<Problem[]> {
  const { files, folders, isDryRun, mode, pagesCount, writeLine } = options;
  const inSource = files.filter(propIsDefined("source"));
  const compared = await RunCopyFilesHelpers.compareFiles({
    folders,
    files: inSource,
  });
  // Going back only adds files, because the old folder may be the only backup.
  const kept: PageFile[] =
    mode === "reverse"
      ? compared.different.filter(propIsDefined("target"))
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
        line: `Not the same in ${folders.targetFolder}/: ${RunCopyFilesHelpers.describeBucketFile(file)}`,
        nextStep: RunCopyFilesHelpers.NEXT_STEPS.reverseDiffers,
      };
    }),
    ...syncProblems,
  ];
}

async function _cleanUpOldFolder(
  options: Readonly<{
    isDryRun: boolean;
    folders: Readonly<Folders>;
    writeLine: (text: string) => void;
  }>,
): Promise<Problem[]> {
  const { folders, isDryRun, writeLine } = options;
  const oldFiles = RunCopyFilesHelpers.flattenBucketFiles(folders.sources);
  if (isDryRun) {
    writeLine(
      `Would delete ${oldFiles.length} files in ${folders.sourceFolder}/.`,
    );
    return [];
  }
  const result = await RunCopyFilesHelpers.deleteAllFiles({
    store: folders.store,
    folder: folders.sourceFolder,
    files: oldFiles,
  });
  writeLine(
    `Deleted ${result.deleted.length} files in ${folders.sourceFolder}/.`,
  );
  return result.problems;
}

function _reportCopyProblems(
  options: Readonly<{
    problems: readonly Problem[];
    isDryRun: boolean;
    writeLine: (line: string) => void;
  }>,
): 0 | 1 {
  const { isDryRun, problems, writeLine } = options;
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

async function _finalizeCopyFiles(
  options: Readonly<FinalizeOptions>,
): Promise<0 | 1> {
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
  const allProblems = [...problems];
  if (!isDryRun || mode === "cleanUp") {
    const publicFiles = files.filter((file) => {
      return file.bucket === "published" && !missing.includes(file);
    });
    const visitor = await RunCopyFilesVisitor.checkFilesAsVisitor({
      folders,
      openFolder,
      files: publicFiles,
    });
    allProblems.push(...visitor.problems);
    writeLine(
      `Public files opened as a visitor: ${visitor.numOpened}. ` +
        "Files for a workspace only, compared but not opened: " +
        `${files.length - missing.length - publicFiles.length}.`,
    );
  }
  // The only step that deletes originals, so nothing may stand in the way
  if (mode === "cleanUp" && allProblems.length === 0) {
    allProblems.push(
      ...(await _cleanUpOldFolder({ isDryRun, folders, writeLine })),
    );
  }
  return _reportCopyProblems({ problems: allProblems, isDryRun, writeLine });
}

type ExecuteCopyPlanOptions = {
  options: CopyFilesOptions;
  folders: Folders;
  files: readonly PageFile[];
  pagesCount: number;
  busyPageIds: ReadonlySet<string>;
  openFolder: FilesFolder;
  isDatabaseChanged: boolean;
};

async function _executeCopyPlan(
  params: Readonly<ExecuteCopyPlanOptions>,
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
    const pruneProblems = await RunCopyFilesVisitor.pruneOutdatedCopies({
      isDryRun,
      folders,
      files,
      busyPageIds,
      hasProblems: problems.length > 0,
      writeLine,
    });
    problems.push(...pruneProblems);
  }
  const { missing, problems: missingProblems } =
    await RunCopyFilesVisitor.checkMissingFiles({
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
export async function runCopyFiles(
  options: Readonly<CopyFilesOptions>,
): Promise<0 | 1> {
  const { mode, store, writeLine } = options;
  const [sourceFolder, targetFolder]: [FilesFolder, FilesFolder] =
    mode === "reverse"
      ? ["data-pages", "dashboards"]
      : ["dashboards", "data-pages"];
  // Files before pages: the files of a page that is published meanwhile are
  // then not in the lists, instead of looking like files nobody needs.
  const [sources, targets] = await Promise.all([
    RunCopyFilesHelpers.listByPath({ store, folder: sourceFolder }),
    RunCopyFilesHelpers.listByPath({ store, folder: targetFolder }),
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
    files: RunCopyFilesHelpers.getPageFiles({ pages, sources, targets }),
    pagesCount: pages.length,
    busyPageIds,
    openFolder,
    isDatabaseChanged,
  });
}
