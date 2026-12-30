import { prop } from "@avandar/utils";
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
  deleteFiles: (
    options: Readonly<{ bucket: Bucket; paths: readonly string[] }>,
  ) => Promise<void>;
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

/** What went wrong with one file, and what the person running this can do. */
type Problem = Readonly<{ line: string; nextStep: string }>;

const BUCKETS = ["published", "published-private"] as const;
const NUM_PARALLEL = 8;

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
} as const;

/** Runs `run` for every item, a few at a time, and keeps the order. */
async function _mapInParallel<Item, Result>(
  items: readonly Item[],
  run: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (let start = 0; start < items.length; start += NUM_PARALLEL) {
    results.push(
      ...(await Promise.all(items.slice(start, start + NUM_PARALLEL).map(run))),
    );
  }
  return results;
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

async function _deleteAll(
  options: Readonly<{
    store: PublishedFilesStore;
    folder: FilesFolder;
    files: ReadonlyArray<Readonly<{ bucket: Bucket; path: string }>>;
  }>,
): Promise<void> {
  const { files, folder, store } = options;
  await Promise.all(
    BUCKETS.map(async (bucket) => {
      const paths = files
        .filter((file) => {
          return file.bucket === bucket;
        })
        .map((file) => {
          return `${folder}/${file.path}`;
        });
      if (paths.length > 0) {
        await store.deleteFiles({ bucket, paths });
      }
    }),
  );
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

/** Copies the files, lists the folder again and returns what went wrong. */
async function _copyAndCompare(
  folders: Folders,
  files: readonly PageFile[],
): Promise<Problem[]> {
  const { sourceFolder, store, targetFolder } = folders;
  await _mapInParallel(files, async ({ bucket, path, target }) => {
    if (target) {
      await store.deleteFiles({ bucket, paths: [`${targetFolder}/${path}`] });
    }
    await store.copyFile({
      bucket,
      from: `${sourceFolder}/${path}`,
      to: `${targetFolder}/${path}`,
    });
  });
  const copies = await _listByPath(store, targetFolder);
  const isCopied = await _mapInParallel(files, (file) => {
    return _isSame(folders, {
      ...file,
      target: copies[file.bucket].get(file.path),
    });
  });
  return files
    .filter((_file, index) => {
      return isCopied[index] === false;
    })
    .map((file) => {
      return {
        line: `Copied, but not the same: ${_describe(file)}`,
        nextStep: NEXT_STEPS.copyDiffers,
      };
    });
}

/** Opens every public file as a visitor, in both folders. */
async function _checkAsVisitor(
  options: Readonly<{
    folders: Folders;
    openFolder: FilesFolder;
    files: readonly PageFile[];
  }>,
): Promise<Problem[]> {
  const { files, folders, openFolder } = options;
  const { sourceFolder, store, targetFolder } = folders;
  const closedFolder =
    openFolder === sourceFolder ? targetFolder : sourceFolder;
  const problems = await _mapInParallel(files, async ({ bucket, path }) => {
    const [canOpen, canOpenClosed] = await Promise.all([
      store.canVisitorOpen({ bucket, folder: openFolder, path }),
      store.canVisitorOpen({ bucket, folder: closedFolder, path }),
    ]);
    return [
      ...(canOpen
        ? []
        : [
            {
              line: `A visitor cannot open ${openFolder}/${path}`,
              nextStep: NEXT_STEPS.cannotOpen,
            },
          ]),
      ...(canOpenClosed
        ? [
            {
              line: `A visitor can open ${closedFolder}/${path}`,
              nextStep: NEXT_STEPS.canOpenClosed,
            },
          ]
        : []),
    ];
  });
  return problems.flat();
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
  const isSame = await _mapInParallel(inSource, (file) => {
    return _isSame(folders, file);
  });
  const different = inSource.filter((_file, index) => {
    return isSame[index] === false;
  });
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
      `${inSource.length - different.length} are already the same in ` +
      `${targetFolder}/, ${toCopy.length} to copy.`,
  );

  const problems: Problem[] = kept.map((file) => {
    return {
      line: `Not the same in ${targetFolder}/: ${_describe(file)}`,
      nextStep: NEXT_STEPS.reverseDiffers,
    };
  });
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
    outdated.forEach((file) => {
      const verb = isDryRun ? "Would delete" : "Deleted";
      writeLine(`${verb} an outdated copy: ${_describe(file)}`);
    });
    if (!isDryRun) {
      await _deleteAll({ store, folder: targetFolder, files: outdated });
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
    problems.push(
      ...(await _checkAsVisitor({ folders, openFolder, files: publicFiles })),
    );
    writeLine(
      `Public files opened as a visitor: ${publicFiles.length}. ` +
        "Files for a workspace only, compared but not opened: " +
        `${files.length - missing.length - publicFiles.length}.`,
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
  if (mode === "cleanUp") {
    const oldFiles = _flatten(sources);
    if (!isDryRun) {
      await _deleteAll({ store, folder: sourceFolder, files: oldFiles });
    }
    const verb = isDryRun ? "Would delete" : "Deleted";
    writeLine(`${verb} ${oldFiles.length} files in ${sourceFolder}/.`);
  }
  writeLine(isDryRun ? "Nothing was changed." : "Everything is in place.");
  return 0;
}
