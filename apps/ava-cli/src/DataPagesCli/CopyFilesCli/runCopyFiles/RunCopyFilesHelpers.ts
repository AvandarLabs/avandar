import {
  limitParallel,
  MAX_PARALLEL_CALLS,
} from "@ava-cli/DataPagesCli/CopyFilesCli/limitParallel";
import {
  PUBLISHED_BUCKETS,
  PublishedPageFiles,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";
import { makeMap, prop, propEq } from "@avandar/utils";
import type {
  Bucket,
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

/** Both folders as they are now, and the page files in them. */
export type Folders = {
  store: PublishedFilesStore;
  sourceFolder: FilesFolder;
  targetFolder: FilesFolder;
  sources: Record<Bucket, Map<string, StoredFile>>;
  targets: Record<Bucket, Map<string, StoredFile>>;
};

/**
 * A single file belonging to a published page, with its source and target
 * entries.
 */
export type PageFile = {
  page: PublishedPage;
  bucket: Bucket;
  path: string;
  source: StoredFile | undefined;
  target: StoredFile | undefined;
};

/** A bucket-qualified file path without its folder prefix. */
export type BucketFile = { bucket: Bucket; path: string };

/** What went wrong with one file, and what the person running this can do. */
export type Problem = { line: string; nextStep: string };

/** One next step per kind of problem. */
const NEXT_STEPS = {
  /** Next step when a copied file differs from its source. */
  copyDiffers:
    "run this again, which replaces the copy. If it still differs, stop.",
  /** Next step when a copy differs during clean-up. */
  cleanUpDiffers:
    "run the command without --clean-up, then the clean-up again.",
  /** Next step when a copy differs during reverse. */
  reverseDiffers:
    "download both files and compare them. If the one in dashboards/ is " +
    "wrong, delete it and run this again. If the one in data-pages/ is " +
    "wrong, run the command without --reverse, which copies it again.",
  /** Next step when a visitor cannot open a public file. */
  cannotOpen:
    "check that the file is there and that the database has its storage " +
    "rules, then run this again.",
  /** Next step when a visitor can open a file in the closed folder. */
  canOpenClosed:
    "check the storage rules in the database, then run this again.",
  /** Next step when a storage or database call fails. */
  callFailed:
    "fix what the line names, then run this again. It continues from what " +
    "is already stored.",
  /**
   * Next step when a visitor check fails. A wrong public key reads as a
   * bucket that is not there.
   */
  checkFailed:
    "check the connection and VITE_SUPABASE_ANON_KEY in the env file, then " +
    "run this again.",
  /** Next step when storage leaves a deleted file behind. */
  notDeleted:
    "run this again. If the file stays, delete it in the storage view.",
} as const;

/** Runs `run` for every item, a few at a time, and keeps the order. */
async function _mapInParallel<Item, Result>(
  options: Readonly<{
    items: readonly Item[];
    run: (item: Item) => Promise<Result>;
  }>,
): Promise<Result[]> {
  const { items, run } = options;
  const runLimited = limitParallel(MAX_PARALLEL_CALLS);
  return await Promise.all(
    items.map((item) => {
      return runLimited(() => {
        return run(item);
      });
    }),
  );
}

/** Turns a call that failed into a problem, so the other files still run. */
function _toProblem(error: unknown): Problem {
  return {
    line: error instanceof Error ? error.message : String(error),
    nextStep: NEXT_STEPS.callFailed,
  };
}

/**
 * Lists every file in one folder across both buckets, indexed by relative
 * path.
 */
async function _listByPath(
  options: Readonly<{ store: PublishedFilesStore; folder: FilesFolder }>,
): Promise<Record<Bucket, Map<string, StoredFile>>> {
  const { folder, store } = options;
  const [published, publishedPrivate] = await Promise.all(
    PUBLISHED_BUCKETS.map(async (bucket) => {
      const files = await store.listFiles({ bucket, folder });
      return makeMap(files, { key: "path" });
    }),
  );
  return {
    published: published ?? new Map(),
    "published-private": publishedPrivate ?? new Map(),
  };
}

/** Resolves every file needed by or currently published for the given pages. */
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
        return PublishedPageFiles.isPublishedNow({ page, path });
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
function _describeBucketFile(file: Readonly<BucketFile>): string {
  return `${file.bucket}/${file.path}`;
}

/** All stored files of both buckets as one list. */
function _flattenBucketFiles(
  filesByBucket: Readonly<Record<Bucket, Map<string, StoredFile>>>,
): BucketFile[] {
  return PUBLISHED_BUCKETS.flatMap((bucket) => {
    return Array.from(filesByBucket[bucket].keys(), (path) => {
      return { bucket, path };
    });
  });
}

async function _deleteBucketFiles(
  options: Readonly<{
    store: PublishedFilesStore;
    bucket: Bucket;
    folder: FilesFolder;
    inBucket: readonly BucketFile[];
  }>,
): Promise<{ deleted: BucketFile[]; problems: Problem[] }> {
  const { bucket, folder, inBucket, store } = options;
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
    const wasRemoved = (file: Readonly<BucketFile>): boolean => {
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
                  line: `Storage did not delete ${bucket}/${folder}/${file.path}`,
                  nextStep: NEXT_STEPS.notDeleted,
                };
              }),
    };
  } catch (error: unknown) {
    return { deleted: [], problems: [_toProblem(error)] };
  }
}

/** Deletes the files of one folder, and says which of them really went. */
async function _deleteAllFiles(
  options: Readonly<{
    store: PublishedFilesStore;
    folder: FilesFolder;
    files: readonly BucketFile[];
  }>,
): Promise<{ deleted: BucketFile[]; problems: Problem[] }> {
  const { files, folder, store } = options;
  const results = await Promise.all(
    PUBLISHED_BUCKETS.map((bucket) => {
      const inBucket = files.filter(propEq("bucket", bucket));
      return _deleteBucketFiles({ store, bucket, folder, inBucket });
    }),
  );
  return {
    deleted: results.flatMap(prop("deleted")),
    problems: results.flatMap(prop("problems")),
  };
}

async function _isSame(
  options: Readonly<{ folders: Readonly<Folders>; file: Readonly<PageFile> }>,
): Promise<boolean> {
  const { file, folders } = options;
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
async function _compareFiles(
  options: Readonly<{
    folders: Readonly<Folders>;
    files: readonly PageFile[];
  }>,
): Promise<{ same: PageFile[]; different: PageFile[]; problems: Problem[] }> {
  const { files, folders } = options;
  const results = await _mapInParallel({
    items: files,
    run: async (file) => {
      try {
        return { file, isSame: await _isSame({ folders, file }) };
      } catch (error: unknown) {
        return { file, problem: _toProblem(error) };
      }
    },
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
async function _copyOneFile(
  options: Readonly<{ folders: Readonly<Folders>; file: Readonly<PageFile> }>,
): Promise<void> {
  const { file, folders } = options;
  const { bucket, path, target } = file;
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

async function _tryCopyOneFile(
  options: Readonly<{
    folders: Readonly<Folders>;
    file: PageFile;
  }>,
): Promise<{ file: PageFile; problem?: Problem }> {
  const { file, folders } = options;
  try {
    await _copyOneFile({ folders, file });
    return { file };
  } catch (error: unknown) {
    return { file, problem: _toProblem(error) };
  }
}

/** Copies the files, lists the folder again and returns what went wrong. */
async function _copyAndCompareFiles(
  options: Readonly<{
    folders: Readonly<Folders>;
    files: readonly PageFile[];
  }>,
): Promise<Problem[]> {
  const { files, folders } = options;
  if (files.length === 0) {
    return [];
  }
  const results = await _mapInParallel({
    items: files,
    run: (file) => {
      return _tryCopyOneFile({ folders, file });
    },
  });
  const copies = await _listByPath({
    store: folders.store,
    folder: folders.targetFolder,
  });
  const { different, problems } = await _compareFiles({
    folders,
    files: results.flatMap(({ file, problem }) => {
      return problem
        ? []
        : [{ ...file, target: copies[file.bucket].get(file.path) }];
    }),
  });
  return [
    ...results.flatMap(({ problem }) => {
      return problem ? [problem] : [];
    }),
    ...problems,
    ...different.map((file) => {
      return {
        line: `Copied, but not the same: ${_describeBucketFile(file)}`,
        nextStep: NEXT_STEPS.copyDiffers,
      };
    }),
  ];
}

/** Storage listing, comparison, copying, and deletion helpers. */
export const RunCopyFilesHelpers = {
  /** Standard remediation messages for copy-files problems. */
  NEXT_STEPS,
  /** Runs an async mapper over items with bounded concurrency. */
  mapInParallel: _mapInParallel,
  /** Lists files in a folder across both buckets indexed by path. */
  listByPath: _listByPath,
  /** Collects expected page files from published page records. */
  getPageFiles: _getPageFiles,
  /** Formats a bucket and path pair for log output. */
  describeBucketFile: _describeBucketFile,
  /** Flattens a per-bucket file map into a single list. */
  flattenBucketFiles: _flattenBucketFiles,
  /** Deletes all files in a folder across both buckets. */
  deleteAllFiles: _deleteAllFiles,
  /** Compares source files against their target copies. */
  compareFiles: _compareFiles,
  /** Copies files to the target folder and verifies the copies match. */
  copyAndCompareFiles: _copyAndCompareFiles,
};
