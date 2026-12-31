import { runCopyFiles } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import type {
  FilesFolder,
  PublishedPage,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

/** Legacy snapshot revision UUID used before versioned revisions. */
export const LEGACY = "00000000-0000-0000-0000-000000000000";
/** Fixture dataset UUID referenced by test page configs. */
export const DATASET = "a1b2c3d4-e5f6-4711-8abc-def012345678";
/** Fixture map UUID referenced by test page configs. */
export const MAP = "b1b2c3d4-e5f6-4711-8abc-def012345678";
/** Public dataset file path under its folder. */
export const PUBLIC_FILE = `public-page/revisions/r1/datasets/${DATASET}.parquet`;
/** Public map file path under its folder. */
export const MAP_FILE = `public-page/revisions/r1/maps/${MAP}.json`;
/** Legacy dataset file path under its folder. */
export const LEGACY_FILE = `old-page/datasets/${DATASET}.parquet`;
/** Workspace-private dataset file path under its folder. */
export const TEAM_FILE = `team-page/revisions/r1/datasets/${DATASET}.parquet`;

/**
 * Page content as the database stores it: the app writes its keys in snake
 * case.
 */
export const CONFIG = {
  /** Block list stored inside the page config. */
  content: [
    {
      type: "DataViz",
      props: { nl_query: { raw_sql: `SELECT * FROM "${DATASET}"` } },
    },
  ],
};

/** Default fixture pages for `runCopyFiles` tests. */
export const PAGES: PublishedPage[] = [
  {
    id: "public-page",
    visibility: "public",
    snapshotRevision: "r1",
    config: {
      content: [...CONFIG.content, { type: "Map", props: { map_id: MAP } }],
    },
  },
  {
    id: "old-page",
    visibility: "public",
    snapshotRevision: LEGACY,
    config: CONFIG,
  },
  {
    id: "team-page",
    visibility: "workspace",
    snapshotRevision: "r1",
    config: CONFIG,
  },
];

/** Expected copied keys under `data-pages/` for the default fixture set. */
export const COPIED_KEYS = [
  `published-private/data-pages/${TEAM_FILE}`,
  `published/data-pages/${LEGACY_FILE}`,
  `published/data-pages/${PUBLIC_FILE}`,
  `published/data-pages/${MAP_FILE}`,
].toSorted();

/** The public page with one chart that runs `rawSql`. */
export function makePageWithSql(rawSql: string): PublishedPage {
  return {
    ...PAGES[0]!,
    config: {
      content: [{ type: "DataViz", props: { nl_query: { raw_sql: rawSql } } }],
    },
  };
}

type SetUpOptions = {
  pages?: PublishedPage[];
  files?: Record<string, string>;
  openFolder?: FilesFolder;
  busyPageIds?: string[];
  missingBefore?: string[];
};

/** Mutable state inspected and tweaked by `runCopyFiles` tests. */
export type CopyFilesTestState = {
  openFolder: FilesFolder;
  pages: PublishedPage[];
  missing: string[];
  lines: string[];
  files: Map<string, string>;
  /** How often the last run listed a folder of a bucket. */
  numListCalls: number;
  /** Changes a file while it is copied. */
  corrupt: string | undefined;
  /** Files a visitor gets an error for. */
  blocked: Set<string>;
  /** Files a visitor can open whatever folder the rules look at. */
  exposed: Set<string>;
  /** Calls that fail, as `copy published/data-pages/...`. */
  failing: Set<string>;
  /** Files that storage does not remove, without saying why. */
  stuck: Set<string>;
  /** Happens after the first answer, so in the middle of a run. */
  meanwhile: (() => void) | undefined;
};

/** Harness returned by `setUpCopyFiles`. */
export type CopyFilesTestHarness = {
  state: CopyFilesTestState;
  getKeys: (start: string) => string[];
  run: (
    options: Readonly<{
      mode: "copy" | "reverse" | "cleanUp";
      isDryRun?: boolean;
    }>,
  ) => Promise<0 | 1>;
};

function _failWhenAsked(
  options: Readonly<{ state: CopyFilesTestState; call: string }>,
): void {
  if (options.state.failing.has(options.call)) {
    throw new Error(`Could not ${options.call}: broken`);
  }
}

async function _answer<Result>(
  options: Readonly<{ state: CopyFilesTestState; result: Result }>,
): Promise<Result> {
  // Calls made at the same moment all see the state before the change
  await Promise.resolve();
  options.state.meanwhile?.();
  options.state.meanwhile = undefined;
  return options.result;
}

type CopyStoreFileOptions = {
  files: Map<string, string>;
  state: CopyFilesTestState;
  bucket: string;
  from: string;
  to: string;
};

function _copyStoreFile(options: Readonly<CopyStoreFileOptions>): void {
  const { bucket, files, from, state, to } = options;
  _failWhenAsked({ state, call: `copy ${bucket}/${to}` });
  if (files.has(`${bucket}/${to}`)) {
    throw new Error("The resource already exists");
  }
  const content = files.get(`${bucket}/${from}`) ?? "";
  files.set(
    `${bucket}/${to}`,
    to === state.corrupt ? content.toUpperCase() : content,
  );
}

function _listStoreFiles(
  options: Readonly<{
    files: Map<string, string>;
    bucket: string;
    folder: string;
  }>,
) {
  const start = `${options.bucket}/${options.folder}/`;
  return Array.from(options.files.entries())
    .filter(([key]) => {
      return key.startsWith(start);
    })
    .map(([key, content]) => {
      // Tags differ per file, as they do for large files
      return {
        path: key.slice(start.length),
        size: content.length,
        eTag: key,
      };
    });
}

type CanVisitorOpenStoreFileOptions = {
  files: Map<string, string>;
  state: CopyFilesTestState;
  bucket: string;
  folder: string;
  path: string;
};

function _canVisitorOpenStoreFile(
  options: Readonly<CanVisitorOpenStoreFileOptions>,
): boolean {
  const { bucket, files, folder, path, state } = options;
  const key = `${bucket}/${folder}/${path}`;
  _failWhenAsked({ state, call: `check ${key}` });
  return (
    state.exposed.has(key) ||
    (folder === state.openFolder && files.has(key) && !state.blocked.has(path))
  );
}

function _deleteStoreFiles(
  options: Readonly<{
    files: Map<string, string>;
    state: CopyFilesTestState;
    bucket: string;
    paths: readonly string[];
  }>,
): { removedPaths: string[] } {
  const { files, state, bucket, paths } = options;
  _failWhenAsked({ state, call: `delete from ${bucket}` });
  const removedPaths = paths.filter((path) => {
    const key = `${bucket}/${path}`;
    return !state.stuck.has(key) && files.delete(key);
  });
  return { removedPaths };
}

function _createInMemoryStore(
  options: Readonly<{
    files: Map<string, string>;
    busyPageIds: readonly string[];
    state: CopyFilesTestState;
  }>,
): PublishedFilesStore {
  const { busyPageIds, files, state } = options;
  return {
    readPages: () => {
      return _answer({
        state,
        result: {
          openFolder: state.openFolder,
          pages: state.pages,
          busyPageIds: new Set(busyPageIds),
        },
      });
    },
    listFiles: ({ bucket, folder }) => {
      state.numListCalls += 1;
      return _answer({
        state,
        result: _listStoreFiles({ files, bucket, folder }),
      });
    },
    copyFile: async ({ bucket, from, to }) => {
      _copyStoreFile({ files, state, bucket, from, to });
    },
    deleteFiles: async ({ bucket, paths }) => {
      return _deleteStoreFiles({ files, state, bucket, paths });
    },
    readHash: async ({ bucket, folder, path }) => {
      _failWhenAsked({ state, call: `download ${bucket}/${folder}/${path}` });
      return files.get(`${bucket}/${folder}/${path}`) ?? "";
    },
    canVisitorOpen: async ({ bucket, folder, path }) => {
      return _canVisitorOpenStoreFile({ files, state, bucket, folder, path });
    },
  };
}

function _createInitialState(
  options: Readonly<SetUpOptions>,
): CopyFilesTestState {
  const files = new Map(
    Object.entries(
      options.files ?? {
        [`published/dashboards/${PUBLIC_FILE}`]: "public",
        [`published/dashboards/${MAP_FILE}`]: "map",
        [`published/dashboards/${LEGACY_FILE}`]: "legacy",
        [`published-private/dashboards/${TEAM_FILE}`]: "team",
        // An earlier publication, and a publish that never finished
        "published/dashboards/public-page/revisions/r0/datasets/x.parquet": "a",
        "published/dashboards/draft/revisions/r9/datasets/x.parquet": "b",
      },
    ),
  );
  return {
    openFolder: options.openFolder ?? "dashboards",
    pages: options.pages ?? PAGES,
    missing: options.missingBefore ?? [],
    lines: [],
    files,
    numListCalls: 0,
    corrupt: undefined,
    blocked: new Set<string>(),
    exposed: new Set<string>(),
    failing: new Set<string>(),
    stuck: new Set<string>(),
    meanwhile: undefined,
  };
}

/** Storage in memory: `published/dashboards/<page>/...` to its content. */
export function setUpCopyFiles(
  options: Readonly<SetUpOptions> = {},
): CopyFilesTestHarness {
  const state = _createInitialState(options);
  const store = _createInMemoryStore({
    files: state.files,
    busyPageIds: options.busyPageIds ?? [],
    state,
  });
  return {
    state,
    getKeys: (start) => {
      return Array.from(state.files.keys())
        .filter((key) => {
          return key.includes(start);
        })
        .toSorted();
    },
    run: ({ isDryRun = false, mode }) => {
      state.lines = [];
      state.numListCalls = 0;
      return runCopyFiles({
        mode,
        isDryRun,
        store,
        missingFilesList: {
          read: async () => {
            return state.missing;
          },
          write: async (lines) => {
            state.missing = [...lines];
          },
        },
        writeLine: (text) => {
          state.lines.push(text);
        },
      });
    },
  };
}
