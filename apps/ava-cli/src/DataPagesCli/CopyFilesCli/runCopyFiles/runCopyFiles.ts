import { isDefined, prop } from "@avandar/utils";
import { MAX_PARALLEL_CALLS } from "@ava-cli/DataPagesCli/CopyFilesCli/limitParallel/limitParallel";
import { PublishedPageFiles } from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type {
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";

type Bucket = "published" | "published-private";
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
  ) => Promise<
    Readonly<{ removedPaths: readonly string[]; failure?: string }>
  >;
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

type CopyFilesOptions = Readonly<{
  mode: "copy" | "reverse" | "cleanUp";
  isDryRun: boolean;
  store: PublishedFilesStore;
  missingFilesList: MissingFilesList;
  writeLine: (text: string) => void;
}>;

/** Both folders as they are now, and the page files in them. */
type Folders = Readonly<{
  store: PublishedFilesStore;
  sourceFolder: FilesFolder;
  targetFolder: FilesFolder;
  sources: Record<Bucket, Map<string, StoredFile>>;
  targets: Record<Bucket, Map<string, StoredFile>>;
}>;

type PageFile = Readonly<{
  page: PublishedPage;
  bucket: Bucket;
  path: string;
  source: StoredFile | undefined;
  target: StoredFile | undefined;
}>;

type BucketFile = Readonly<{ bucket: Bucket; path: string }>;

/** What went wrong with one file, and what the person running this can do. */
type Problem = Readonly<{ line: string; nextStep: string }>;

const BUCKETS = ["published", "published-private"] as const;

/** One next step per kind of problem. */
const NEXT_STEPS = {
  copyDiffers:
    "run this again, which replaces the copy. If it still differs, stop.",
  cleanUpDiffers:
    "run the command without --clean-up, then the clean-up again.",
  reverseDiffers:
    "download both files and compare them. If the one in dashboards/ is " +
    "wrong, delete it and run this again. If the one in data-pages/ is " +
    "wrong, run the command without --reverse, which copies it again.",
  cannotOpen:
    "check that the file is there and that the database has its storage " +
    "rules, then run this again.",
  canOpenClosed:
    "check the storage rules in the database, then run this again.",
  callFailed:
    "fix what the line names, then run this again. It continues from what " +
    "is already stored.",
  // A wrong public key reads as a bucket that is not there
  checkFailed:
    "check the connection and VITE_SUPABASE_ANON_KEY in the env file, then " +
    "run this again.",
  notDeleted:
    "run this again. If the file stays, delete it in the storage view.",
} as const;

/** Runs `run` for every item, a few at a time, and keeps the order. */
async function _mapInParallel<Item, Result>(
  items: readonly Item[],
  run: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (let start = 0; start < items.length; start += MAX_PARALLEL_CALLS) {
    const group = items.slice(start, start + MAX_PARALLEL_CALLS);
    results.push(...(await Promise.all(group.map(run))));
  }
  return results;
}

/** Turns a call that failed into a problem, so the other files still run. */
function _toProblem(error: unknown): Problem {
  return {
    line: error instanceof Error ? error.message : String(error),
    nextStep: NEXT_STEPS.callFailed,
  };
}

async function _listByPath(
  store: PublishedFilesStore,
  folder: FilesFolder,
): Promise<Record<Bucket, Map<string, StoredFile>>> {
  const [published, publishedPrivate] = await Promise.all(
    BUCKETS.map(async (bucket) => {
      const files = await store.listFiles({ bucket, folder });
      return new Map(
        files.map((file) => {
          return [file.path, file] as const;
        }),
      );
    }),
  );
  return {
    published: published ?? new Map(),
    "published-private": publishedPrivate ?? new Map(),
  };
}

function _getPageFiles(
  options: Readonly<{
    pages: readonly PublishedPage[];
    sources: Record<Bucket, Map<string, StoredFile>>;
    targets: Record<Bucket, Map<string, StoredFile>>;
  }>,
): PageFile[] {
  return options.pages.flatMap((page) => {
    const bucket = PublishedPageFiles.getBucket(page);
    const sources = options.sources[bucket];
    const targets = options.targets[bucket];
    const storedPaths = [...sources.keys(), ...targets.keys()].filter(
      (path) => {
        return PublishedPageFiles.isPublishedNow(page, path);
      },
    );
    const paths = new Set([
      ...storedPaths,
      ...PublishedPageFiles.getNeededPaths(page),
    ]);
    return Array.from(paths, (path) => {
      return {
        page,
        bucket,
        path,
        source: sources.get(path),
        target: targets.get(path),
      };
    });
  });
}

/** One line per file, with the page, the publication and the file in it. */
function _describe(file: Readonly<{ bucket: Bucket; path: string }>): string {
  return `${file.bucket}/${file.path}`;
}

/** All stored files of both buckets as one list. */
function _flatten(
  filesByBucket: Record<Bucket, Map<string, StoredFile>>,
): Array<Readonly<{ bucket: Bucket; path: string }>> {
  return BUCKETS.flatMap((bucket) => {
    return Array.from(filesByBucket[bucket].keys(), (path) => {
      return { bucket, path };
    });
  });
}

/** Deletes the files of one folder, and says which of them really went. */
async function _deleteAll(
  options: Readonly<{
    store: PublishedFilesStore;
    folder: FilesFolder;
    files: readonly BucketFile[];
  }>,
): Promise<Readonly<{ deleted: BucketFile[]; problems: Problem[] }>> {
  const { files, folder, store } = options;
  const results = await Promise.all(
    BUCKETS.map(async (bucket) => {
      const inBucket = files.filter((file) => {
        return file.bucket === bucket;
      });
      if (inBucket.length === 0) {
        return { deleted: [], problems: [] };
      }
      try {
        const { failure, removedPaths } = await store.deleteFiles({
          bucket,
          paths: inBucket.map((file) => {
            return `${folder}/${file.path}`;
          }),
        });
        const removed = new Set(removedPaths);
        const wasRemoved = (file: BucketFile): boolean => {
          return removed.has(`${folder}/${file.path}`);
        };
        return {
          deleted: inBucket.filter(wasRemoved),
          problems:
            failure !== undefined
              ? [_toProblem(new Error(failure))]
              : inBucket
                  .filter((file) => {
                    return !wasRemoved(file);
                  })
                  .map((file) => {
                    return {
                      line:
                        `Storage did not delete ${bucket}/${folder}/` +
                        file.path,
                      nextStep: NEXT_STEPS.notDeleted,
                    };
                  }),
        };
      } catch (error: unknown) {
        return { deleted: [], problems: [_toProblem(error)] };
      }
    }),
  );
  return {
    deleted: results.flatMap(prop("deleted")),
    problems: results.flatMap(prop("problems")),
  };
}

async function _isSame(folders: Folders, file: PageFile): Promise<boolean> {
  const { sourceFolder, store, targetFolder } = folders;
  const { bucket, path, source, target } = file;
  if (!source || !target || source.size !== target.size) {
    return false;
  }
  if (source.eTag === target.eTag) {
    return true;
  }
  const [sourceHash, targetHash] = await Promise.all([
    store.readHash({ bucket, folder: sourceFolder, path }),
    store.readHash({ bucket, folder: targetFolder, path }),
  ]);
  return sourceHash === targetHash;
}

/** Which files have a copy with other content, or none. */
async function _compare(
  folders: Folders,
  files: readonly PageFile[],
): Promise<
  Readonly<{ same: PageFile[]; different: PageFile[]; problems: Problem[] }>
> {
  const results = await _mapInParallel(files, async (file) => {
    try {
      return { file, isSame: await _isSame(folders, file) };
    } catch (error: unknown) {
      return { file, problem: _toProblem(error) };
    }
  });
  return {
    same: results.flatMap(({ file, isSame }) => {
      return isSame === true ? [file] : [];
    }),
    different: results.flatMap(({ file, isSame }) => {
      return isSame === false ? [file] : [];
    }),
    problems: results.flatMap(({ problem }) => {
      return problem ? [problem] : [];
    }),
  };
}

/** Copies one file over whatever is there. */
async function _copy(
  folders: Folders,
  { bucket, path, target }: PageFile,
): Promise<void> {
  const { sourceFolder, store, targetFolder } = folders;
  if (target) {
    // Storage does not copy onto a file that is there
    const { failure } = await store.deleteFiles({
      bucket,
      paths: [`${targetFolder}/${path}`],
    });
    if (failure !== undefined) {
      throw new Error(failure);
    }
  }
  await store.copyFile({
    bucket,
    from: `${sourceFolder}/${path}`,
    to: `${targetFolder}/${path}`,
  });
}

/** Copies the files, lists the folder again and returns what went wrong. */
async function _copyAndCompare(
  folders: Folders,
  files: readonly PageFile[],
): Promise<Problem[]> {
  const results = await _mapInParallel(files, async (file) => {
    try {
      await _copy(folders, file);
      return { file };
    } catch (error: unknown) {
      return { file, problem: _toProblem(error) };
    }
  });
  const copies = await _listByPath(folders.store, folders.targetFolder);
  const { different, problems } = await _compare(
    folders,
    results.flatMap(({ file, problem }) => {
      return problem
        ? []
        : [{ ...file, target: copies[file.bucket].get(file.path) }];
    }),
  );
  return [
    ...results.flatMap(({ problem }) => {
      return problem ? [problem] : [];
    }),
    ...problems,
    ...different.map((file) => {
      return {
        line: `Copied, but not the same: ${_describe(file)}`,
        nextStep: NEXT_STEPS.copyDiffers,
      };
    }),
  ];
}

/** Opens every public file as a visitor, in both folders. */
async function _checkAsVisitor(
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
  const results = await _mapInParallel(files, async ({ bucket, path }) => {
    /** No problem when the folder answers as it must. */
    const check = async (folder: FilesFolder): Promise<Problem | undefined> => {
      const mustOpen = folder === openFolder;
      try {
        const canOpen = await store.canVisitorOpen({ bucket, folder, path });
        if (canOpen === mustOpen) {
          return undefined;
        }
      } catch (error: unknown) {
        return { ..._toProblem(error), nextStep: NEXT_STEPS.checkFailed };
      }
      return {
        line:
          `A visitor ${mustOpen ? "cannot" : "can"} open ` +
          `${folder}/${path}`,
        nextStep: mustOpen
          ? NEXT_STEPS.cannotOpen
          : NEXT_STEPS.canOpenClosed,
      };
    };
    const [open, closed] = await Promise.all([
      check(openFolder),
      check(closedFolder),
    ]);
    return {
      isOpened: open === undefined,
      problems: [open, closed].filter(isDefined),
    };
  });
  return {
    numOpened: results.filter(prop("isOpened")).length,
    problems: results.flatMap(prop("problems")),
  };
}

/**
 * Copies what every published page has published now from one folder to the
 * other, compares it, and opens public files as a visitor.
 *
 * @returns 0 when nothing stands in the way, otherwise 1.
 */
export async function runCopyFiles(options: CopyFilesOptions): Promise<0 | 1> {
  const { isDryRun, missingFilesList, mode, store, writeLine } = options;
  const [sourceFolder, targetFolder]: [FilesFolder, FilesFolder] =
    mode === "reverse"
      ? ["data-pages", "dashboards"]
      : ["dashboards", "data-pages"];
  // Files before pages: the files of a page that is published meanwhile are
  // then not in the lists, instead of looking like files nobody needs.
  const [sources, targets] = await Promise.all([
    _listByPath(store, sourceFolder),
    _listByPath(store, targetFolder),
  ]);
  const { busyPageIds, openFolder, pages } = await store.readPages();
  const isDatabaseChanged = openFolder === targetFolder;
  if (mode === "cleanUp" && !isDatabaseChanged) {
    writeLine("The database still uses the old folder. Nothing was deleted.");
    writeLine("Next: run the clean-up after the database change.");
    return 1;
  }

  const folders = { store, sourceFolder, targetFolder, sources, targets };
  const files = _getPageFiles({ pages, sources, targets });
  const inSource = files.filter((file) => {
    return file.source !== undefined;
  });
  const compared = await _compare(folders, inSource);
  const { different } = compared;
  // Going back only adds files, because the old folder may be the only backup.
  const kept =
    mode === "reverse"
      ? different.filter((file) => {
          return file.target !== undefined;
        })
      : [];
  const toCopy = different.filter((file) => {
    return !kept.includes(file);
  });
  writeLine(
    `${pages.length} published pages, ${files.length} files. ` +
      `${compared.same.length} are already the same in ` +
      `${targetFolder}/, ${toCopy.length} to copy.`,
  );

  const problems: Problem[] = [
    ...compared.problems,
    ...kept.map((file) => {
      return {
        line: `Not the same in ${targetFolder}/: ${_describe(file)}`,
        nextStep: NEXT_STEPS.reverseDiffers,
      };
    }),
  ];
  if (mode === "cleanUp") {
    toCopy.forEach((file) => {
      problems.push({
        line: `Not the same in ${targetFolder}/: ${_describe(file)}`,
        nextStep: NEXT_STEPS.cleanUpDiffers,
      });
    });
  } else if (!isDryRun) {
    problems.push(...(await _copyAndCompare(folders, toCopy)));
  } else {
    toCopy.forEach((file) => {
      writeLine(`Would copy ${_describe(file)}`);
    });
  }

  // Only copying deletes outdated copies: going back deletes nothing.
  if (mode === "copy") {
    const publishedNow = new Set(files.map(_describe));
    const outdated = _flatten(targets).filter((file) => {
      return (
        !publishedNow.has(_describe(file)) &&
        !busyPageIds.has(file.path.split("/")[0] ?? "")
      );
    });
    if (isDryRun) {
      outdated.forEach((file) => {
        writeLine(`Would delete an outdated copy: ${_describe(file)}`);
      });
    } else if (problems.length > 0) {
      // So far every problem is a copy or a compare that did not work out
      if (outdated.length > 0) {
        writeLine(
          `Outdated copies kept for now: ${outdated.length}. Not every file ` +
            "is copied and compared.",
        );
      }
    } else {
      const result = await _deleteAll({
        store,
        folder: targetFolder,
        files: outdated,
      });
      result.deleted.forEach((file) => {
        writeLine(`Deleted an outdated copy: ${_describe(file)}`);
      });
      problems.push(...result.problems);
    }
  }

  const missing = files.filter((file) => {
    return !file.source && !file.target;
  });
  const missingLines = missing.map(_describe);
  const missingBefore = isDatabaseChanged
    ? new Set(await missingFilesList.read())
    : new Set(missingLines);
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

  if (!isDryRun || mode === "cleanUp") {
    const publicFiles = files.filter((file) => {
      return file.bucket === "published" && !missing.includes(file);
    });
    const visitor = await _checkAsVisitor({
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
    const oldFiles = _flatten(sources);
    if (isDryRun) {
      writeLine(
        `Would delete ${oldFiles.length} files in ${sourceFolder}/.`,
      );
    } else {
      const result = await _deleteAll({
        store,
        folder: sourceFolder,
        files: oldFiles,
      });
      writeLine(
        `Deleted ${result.deleted.length} files in ${sourceFolder}/.`,
      );
      problems.push(...result.problems);
    }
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
