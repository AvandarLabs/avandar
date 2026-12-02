import { createEtlEngine } from "@etl/EtlEngine/createEtlEngine/createEtlEngine";
import { EtlRunFailedError } from "@etl/EtlEngine/EtlRunFailedError";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import type {
  ApiResourceRelation,
  EtlClock,
  EtlEngineConfig,
  EtlRunOptions,
  EtlRunReport,
  EtlRunWindow,
  EtlScope,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type {
  CheckpointStore,
  ListingsStore,
  StoredCheckpoint,
} from "@etl/stores/EtlStores.types";
import type { InMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import type { InMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";

export type FakeConnection = Readonly<{
  id: string;
  modifiedAt: Date;
  relationCount: number;
}>;
export type FakePage = readonly FakeConnection[];
export type FakeDrive = Readonly<{
  key: string;
  pages: readonly FakePage[];
  failAtPage?: number;
  /** Pages for one scope, in place of `pages`. */
  pagesByScope?: Readonly<Record<string, readonly FakePage[]>>;
}>;
export type Recorder = {
  events: string[];
  windows: Map<string, EtlRunWindow>;
  /** Each crawl's window, keyed `<drive>/<scope>`. */
  scopeWindows: Map<string, EtlRunWindow>;
  /** The id of each connection passed to `transform`, in call order. */
  transforms: string[];
  /** `<scope>:<connection id>` for each `transform` call, in order. */
  scopedTransforms: string[];
};
export type FakeConfig = EtlEngineConfig<FakeDrive, FakeConnection, EtlScope>;

export type BuildFakeConfigArgs = Readonly<{
  drives: readonly FakeDrive[];
  recorder: Recorder;
  stores?: EtlStores;
  isIncremental?: boolean;
  supabase?: FakeConfig["supabase"];
  getDriveKey?: FakeConfig["getDriveKey"];
  transform?: FakeConfig["transform"];
  listScopes?: FakeConfig["listScopes"];
  describeDrive?: FakeConfig["describeDrive"];
  clock?: EtlClock;
}>;

export const PIPELINE_NAME = "fake-pipeline";

/** Returns a fixture timestamp `minute` minutes after epoch day. */
export function atMinute(minute: number): Date {
  return new Date(Date.UTC(2026, 9, 1, 0, minute));
}

/** Builds a fake connection fixture. */
export function buildConnection(
  id: string,
  minute: number,
  relationCount = 1,
): FakeConnection {
  return { id, modifiedAt: atMinute(minute), relationCount };
}

/** Builds a fake drive fixture. */
export function buildDrive(
  key: string,
  pages: readonly FakePage[],
  failAtPage?: number,
): FakeDrive {
  return { key, pages, failAtPage };
}

/** Creates an empty event/window/transform recorder for a test run. */
export function createRecorder(): Recorder {
  return {
    events: [],
    windows: new Map(),
    scopeWindows: new Map(),
    transforms: [],
    scopedTransforms: [],
  };
}

function _crawlLabel(drive: FakeDrive, scope: EtlScope): string {
  return scope.key === "all" ? drive.key : `${drive.key}/${scope.key}`;
}

async function* _yieldPagesFrom(
  args: {
    label: string;
    pages: readonly FakePage[];
    failAtPage: number | undefined;
    recorder: Recorder;
  },
  index: number,
): AsyncGenerator<FakePage> {
  if (index >= args.pages.length) {
    return;
  }
  if (args.failAtPage === index) {
    throw new Error(`${args.label} failed`);
  }
  args.recorder.events.push(`${args.label}:page${index}`);
  yield args.pages[index]!;
  yield* _yieldPagesFrom(args, index + 1);
}

async function* _yieldPages(args: {
  label: string;
  pages: readonly FakePage[];
  failAtPage: number | undefined;
  recorder: Recorder;
}): AsyncGenerator<FakePage> {
  try {
    yield* _yieldPagesFrom(args, 0);
  } finally {
    args.recorder.events.push(`${args.label}:closed`);
  }
}

/** Builds default API relations for one fake connection. */
export function buildRelationsFor(
  connection: FakeConnection,
): ApiResourceRelation[] {
  return Array.from({ length: connection.relationCount }, (_, index) => {
    return {
      kind: "api_resource",
      externalDatasetId: connection.id,
      apiResourceId: `${connection.id}-r${index}`,
      apiResourceFormat: "CSV",
      displayName: `Dataset ${connection.id}`,
      organization1Name: "Fake Org",
      sourceUpdatedAt: connection.modifiedAt,
      columns: [
        { name: "a", originalDataType: "text", castDataType: "VARCHAR" },
      ],
    };
  });
}

function _buildExtractAndTransform(
  args: BuildFakeConfigArgs,
): Pick<FakeConfig, "extract" | "transform"> {
  return {
    extract: ({ drive, scope, window }) => {
      const label = _crawlLabel(drive, scope);
      args.recorder.windows.set(drive.key, window);
      args.recorder.scopeWindows.set(`${drive.key}/${scope.key}`, window);
      return _yieldPages({
        label,
        pages: drive.pagesByScope?.[scope.key] ?? drive.pages,
        failAtPage: drive.failAtPage,
        recorder: args.recorder,
      });
    },
    transform: (transformArgs) => {
      const { connection, scope } = transformArgs;
      args.recorder.transforms.push(connection.id);
      args.recorder.scopedTransforms.push(`${scope.key}:${connection.id}`);
      return args.transform === undefined
        ? buildRelationsFor(connection)
        : args.transform(transformArgs);
    },
  };
}

/** Builds an `EtlEngineConfig` fixture backed by a recorder and fake drives. */
export function createFakeConfig(args: BuildFakeConfigArgs): FakeConfig {
  return {
    name: PIPELINE_NAME,
    service: "socrata",
    supabase: args.supabase,
    output: {
      listingsTable: "data_catalog_listings",
      upsertListingsFunction:
        "rpc_data_catalog_listings__upsert_with_relation_columns",
      checkpointsTable: "pipeline_scope_checkpoints",
    },
    stores: args.stores,
    ...(args.clock === undefined ? {} : { clock: args.clock }),
    ...(args.listScopes === undefined ? {} : { listScopes: args.listScopes }),
    ...(args.describeDrive === undefined
      ? {}
      : { describeDrive: args.describeDrive }),
    listDrives: () => {
      args.recorder.events.push("listDrives");
      return args.drives;
    },
    getDriveKey:
      args.getDriveKey ??
      ((drive) => {
        return drive.key;
      }),
    getConnectionId: (connection) => {
      return connection.id;
    },
    ..._buildExtractAndTransform(args),
    incremental:
      args.isIncremental === false
        ? undefined
        : {
            getConnectionTimestamp: (connection) => {
              return connection.modifiedAt;
            },
          },
  };
}

const CHECKPOINTS_BY_LISTINGS = new WeakMap<
  ListingsStore,
  InMemoryCheckpointStore
>();

/** Returns the checkpoint store paired with a listings store fixture. */
export function getCheckpointsFor(
  listings: ListingsStore,
): InMemoryCheckpointStore {
  const existing = CHECKPOINTS_BY_LISTINGS.get(listings);
  if (existing !== undefined) {
    return existing;
  }
  const created = createInMemoryCheckpointStore();
  CHECKPOINTS_BY_LISTINGS.set(listings, created);
  return created;
}

/** Creates an `EtlStores` bundle sharing checkpoints per listings store. */
export function createTestStores(
  listings: ListingsStore = createInMemoryListingsStore(),
  checkpoints: CheckpointStore = getCheckpointsFor(listings),
): EtlStores {
  return { listings, objects: undefined, checkpoints };
}

/** Builds a stored checkpoint fixture for one drive at `minute`. */
export function buildCheckpoint(
  driveKey: string,
  minute: number,
): StoredCheckpoint {
  return {
    pipelineName: PIPELINE_NAME,
    driveKey,
    scopeKey: "all",
    highWaterMark: atMinute(minute),
    pipelineRunId: "earlier-run",
  };
}

/** Returns `[driveKey, highWaterMark]` tuples for stored checkpoints. */
export function getCheckpointValues(
  checkpoints: InMemoryCheckpointStore,
): Array<[string, Date]> {
  return checkpoints.getCheckpoints().map((checkpoint) => {
    return [checkpoint.driveKey, checkpoint.highWaterMark];
  });
}

/** Returns sorted unique `external_dataset_id`s from an in-memory store. */
export function getDatasetIds(listings: InMemoryListingsStore): string[] {
  const ids = listings.getRows().map((row) => {
    return row.external_dataset_id;
  });
  return [...new Set(ids)].sort();
}

/** Counts total rows upserted across all batches of an in-memory store. */
export function getUpsertedRowCount(listings: InMemoryListingsStore): number {
  return listings.getUpsertBatches().reduce((sum, batch) => {
    return sum + batch.length;
  }, 0);
}

/** Runs `createEtlEngine(config).run(options)` with default full mode. */
export function runEngine(
  config: FakeConfig,
  options: EtlRunOptions = { mode: "full" },
): Promise<EtlRunReport> {
  return createEtlEngine(config).run(options);
}

/** Runs the engine and returns the expected `EtlRunFailedError`. */
export async function runEngineFailure(
  config: FakeConfig,
  options: EtlRunOptions = { mode: "full" },
): Promise<EtlRunFailedError> {
  const caught = await runEngine(config, options).then(
    () => {
      return undefined;
    },
    (error: unknown) => {
      return error;
    },
  );
  if (!(caught instanceof EtlRunFailedError)) {
    throw new Error("Expected the run to reject with EtlRunFailedError.");
  }
  return caught;
}

/** Extracts `[driveKey, status, error]` tuples from a run report. */
export function getCrawlStatuses(
  report: EtlRunReport,
): Array<[string, string, string | undefined]> {
  return report.crawls.map((crawl) => {
    return [crawl.driveKey, crawl.status, crawl.error];
  });
}

/** Extracts `[driveKey, scopeKey, status]` tuples from a run report. */
export function getCrawlsSummary(
  report: EtlRunReport,
): Array<[string, string, string]> {
  return report.crawls.map((crawl) => {
    return [crawl.driveKey, crawl.scopeKey, crawl.status];
  });
}

/** A clock whose monotonic time moves 1 ms each time it is read. */
export function createTickingClock(): EtlClock {
  let elapsedMs = 0;
  return {
    now: () => {
      return new Date(Date.UTC(2026, 9, 22) + elapsedMs);
    },
    monotonicMs: () => {
      elapsedMs += 1;
      return elapsedMs;
    },
  };
}
