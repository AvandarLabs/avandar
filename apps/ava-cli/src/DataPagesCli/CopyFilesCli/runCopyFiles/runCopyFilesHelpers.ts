import { MAX_PARALLEL_CALLS } from "@ava-cli/DataPagesCli/CopyFilesCli/limitParallel/limitParallel";
import { PublishedPageFiles } from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import { prop } from "@avandar/utils";
import type {
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

/** Storage buckets that hold published page files. */
export type Bucket = "published" | "published-private";

/** Both folders as they are now, and the page files in them. */
export type Folders = Readonly<{
  store: PublishedFilesStore;
  sourceFolder: FilesFolder;
  targetFolder: FilesFolder;
  sources: Record<Bucket, Map<string, StoredFile>>;
  targets: Record<Bucket, Map<string, StoredFile>>;
}>;

/**
 * A single file belonging to a published page, with its source and target
 * entries.
 */
export type PageFile = Readonly<{
  page: PublishedPage;
  bucket: Bucket;
  path: string;
  source: StoredFile | undefined;
  target: StoredFile | undefined;
}>;

/** A bucket-qualified file path without its folder prefix. */
export type BucketFile = Readonly<{ bucket: Bucket; path: string }>;

/** What went wrong with one file, and what the person running this can do. */
export type Problem = Readonly<{ line: string; nextStep: string }>;

/** Both storage buckets checked by the copy command. */
export const BUCKETS = ["published", "published-private"] as const;

/** One next step per kind of problem. */
export const NEXT_STEPS = {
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
export async function mapInParallel<Item, Result>(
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
export async function listByPath(
  options: Readonly<{ store: PublishedFilesStore; folder: FilesFolder }>,
): Promise<Record<Bucket, Map<string, StoredFile>>> {
  const { folder, store } = options;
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

/** Resolves every file needed by or currently published for the given pages. */
export function getPageFiles(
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
export function describeBucketFile(file: BucketFile): string {
  return `${file.bucket}/${file.path}`;
}

/** All stored files of both buckets as one list. */
export function flattenBucketFiles(
  filesByBucket: Record<Bucket, Map<string, StoredFile>>,
): BucketFile[] {
  return BUCKETS.flatMap((bucket) => {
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
): Promise<Readonly<{ deleted: BucketFile[]; problems: Problem[] }>> {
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
export async function deleteAllFiles(
  options: Readonly<{
    store: PublishedFilesStore;
    folder: FilesFolder;
    files: readonly BucketFile[];
  }>,
): Promise<Readonly<{ deleted: BucketFile[]; problems: Problem[] }>> {
  const { files, folder, store } = options;
  const results = await Promise.all(
    BUCKETS.map((bucket) => {
      const inBucket = files.filter((file) => {
        return file.bucket === bucket;
      });
      return _deleteBucketFiles({ store, bucket, folder, inBucket });
    }),
  );
  return {
    deleted: results.flatMap(prop("deleted")),
    problems: results.flatMap(prop("problems")),
  };
}

async function _isSame(
  options: Readonly<{ folders: Folders; file: PageFile }>,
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
export async function compareFiles(
  options: Readonly<{ folders: Folders; files: readonly PageFile[] }>,
): Promise<
  Readonly<{ same: PageFile[]; different: PageFile[]; problems: Problem[] }>
> {
  const { files, folders } = options;
  const results = await mapInParallel({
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
  options: Readonly<{ folders: Folders; file: PageFile }>,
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

/** Copies the files, lists the folder again and returns what went wrong. */
export async function copyAndCompareFiles(
  options: Readonly<{ folders: Folders; files: readonly PageFile[] }>,
): Promise<Problem[]> {
  const { files, folders } = options;
  if (files.length === 0) {
    return [];
  }
  const results = await mapInParallel({
    items: files,
    run: async (file) => {
      try {
        await _copyOneFile({ folders, file });
        return { file };
      } catch (error: unknown) {
        return { file, problem: _toProblem(error) };
      }
    },
  });
  const copies = await listByPath({
    store: folders.store,
    folder: folders.targetFolder,
  });
  const { different, problems } = await compareFiles({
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
        line: `Copied, but not the same: ${describeBucketFile(file)}`,
        nextStep: NEXT_STEPS.copyDiffers,
      };
    }),
  ];
}
