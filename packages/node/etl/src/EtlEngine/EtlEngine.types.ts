import type { UUID } from "@avandar/utils";
import type { EtlWorkspaceLoadabilityRules } from "@etl/EtlConfig/EtlConfig.types";
import type { Relation } from "@etl/EtlEngine/EtlRelation.types";
import type { EtlWriteThrottleEvent } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type {
  CheckpointStore,
  DrivesStore,
  ListingsStore,
  ObjectStore,
} from "@etl/stores/EtlStores.types";
import type {
  ExecutionDenominators,
  ExecutionInvocation,
  ExecutionStageTimings,
  ExecutionStore,
} from "@etl/stores/ExecutionStore.types";
import type { ExecutionFunctions } from "@etl/stores/SupabaseExecutionStore/createSupabaseExecutionStore";

export type {
  ApiResourceRelation,
  FreshnessProbe,
  ListingCompanion,
  PipelineParquetRelation,
  Relation,
  RelationColumn,
  RelationDescription,
} from "@etl/EtlEngine/EtlRelation.types";

/** A value, or a promise of one. */
export type PromisedOrValue<T> = Promise<T> | T;

/** Reads the time, for timing stages and dating crawls. */
export type EtlClock = Readonly<{
  /** The current date and time. */
  now: () => Date;
  /** Milliseconds from an arbitrary origin that never goes backwards. */
  monotonicMs: () => number;
  /**
   * Waits `ms` milliseconds: how the engine pauses between writes when the
   * database slows down or fails. Omit to wait on a real timer, as
   * `SYSTEM_CLOCK` does. A test clock can advance its own time instead.
   */
  sleep?: (ms: number) => Promise<void>;
}>;

/**
 * A pipeline's own counters and timers, collected per crawl into the
 * crawl's `pipelineMetrics`. Name them `<pipeline>.<what>`, such as
 * `hdx.parquet_footer_reads`.
 */
export type EtlPipelineMetrics = Readonly<{
  /** Adds `by` (default 1) to a counter. */
  increment: (name: string, by?: number) => void;
  /** Runs `work` and adds how long it took, in milliseconds, to a timer. */
  time: <T>(name: string, work: () => Promise<T>) => Promise<T>;
}>;

/** Everything one crawl measured. */
export type EtlCrawlMetrics = Readonly<{
  timings: ExecutionStageTimings;
  denominators: ExecutionDenominators;
  pipelineMetrics: Readonly<Record<string, number>>;
}>;

/** Identifies one `run()`. Written to `pipeline_run_id`. */
export type EtlPipelineRunId = UUID<"PipelineRun">;

/**
 * How a run picks a crawl's lower bound when no `since` is given: `full` has
 * none, and `incremental` starts at the scope's checkpoint.
 */
export type EtlRunMode = "full" | "incremental";

/** Options for one `run()`. */
export type EtlRunOptions = Readonly<{
  mode: EtlRunMode;
  /** Inclusive lower bound on source timestamps. Beats the checkpoint. */
  since?: Date;
  /** Exclusive upper bound on source timestamps. */
  until?: Date;
  /** The most connections to process, counted across every drive. */
  limit?: number;
  /** Crawl only these scope keys. Omit to crawl every scope. */
  scopes?: readonly string[];
  /**
   * How the run was started, recorded with it. A run without one, such as
   * a test or script calling a pipeline's `run()` directly, is not
   * recorded.
   */
  invocation?: ExecutionInvocation;
  /**
   * Called as the run moves: when a crawl starts, after each page it loads,
   * and when it ends. Lets a caller show that a long run has not hung.
   */
  onProgress?: (progress: EtlRunProgress) => void;
}>;

/**
 * Where a run is, as `EtlRunOptions.onProgress` receives it. The counts are
 * totals for the whole run so far, not for the one crawl. A crawl the limit
 * skips only reports `crawl_finished`.
 */
export type EtlRunProgress = Readonly<{
  /**
   * `write_throttled` reports that the crawl eased off the database: after a
   * slow write, or a transient failure it will retry. `throttle` says which.
   */
  stage: "crawl_started" | "page_loaded" | "crawl_finished" | "write_throttled";
  driveKey: string;
  scopeKey: string;
  /** The crawl's 1-based position among the run's crawls. */
  crawlNumber: number;
  crawlCount: number;
  /** The run's limit on connections, when it has one. */
  limit: number | undefined;
  connectionsFetched: number;
  relationsTransformed: number;
  /** Columns the transformed relations declare. */
  columnsFound: number;
  /** How the crawl ended. Set only on `crawl_finished`. */
  status?: EtlCrawlStatus;
  /** What the crawl did to ease off. Set only on `write_throttled`. */
  throttle?: EtlWriteThrottleEvent;
}>;

/** The `[since, until)` range of source timestamps one drive's crawl covers. */
export type EtlRunWindow = Readonly<{
  since: Date | undefined;
  until: Date | undefined;
}>;

/**
 * One slice of a drive that is crawled and resumed on its own, such as one
 * file format or one category. A pipeline adds whatever fields its `extract`
 * and `transform` need to filter by it.
 */
export type EtlScope = Readonly<{
  /** Unique within one drive. Matches `ETL_SCOPE_KEY_PATTERN`. */
  key: string;
}>;

/**
 * An organization level, broadest first, the way admin1, admin2, and admin3
 * nest administrative boundaries. Level 1 might be a city and level 2 one of
 * its agencies.
 */
export type EtlOrganizationLevel = 1 | 2 | 3 | 4;

/**
 * What each organization level is called on one drive, such as `City` for
 * level 1 and `Agency` for level 2. A level with no label is one the drive
 * does not use.
 */
export type EtlOrganizationLabels = Readonly<
  Partial<Record<EtlOrganizationLevel, string>>
>;

/** What the engine records about one drive in the drives table. */
export type EtlDriveDescription = Readonly<{
  organizationLabels: EtlOrganizationLabels;
}>;

/** The tables, function, and bucket the engine writes to. */
export type EtlOutput = Readonly<{
  listingsTable: string;
  /**
   * The database function that upserts listings with their relation columns
   * in one transaction, such as
   * `rpc_data_catalog_listings__upsert_with_relation_columns`.
   */
  upsertListingsFunction: string;
  /**
   * The checkpoints table. Required when the config has `incremental`,
   * because incremental crawls resume from it.
   */
  checkpointsTable?: string;
  /** Required only when a pipeline returns `pipeline_parquet` relations. */
  bucket?: string;
  /**
   * The database functions that record each run, such as
   * `rpc_pipeline_executions__start`. Omit to record nothing.
   */
  executionFunctions?: ExecutionFunctions;
  /**
   * The drives table, such as `data_catalog_drives`. Omit to record no
   * drives.
   */
  drivesTable?: string;
}>;

/** Where a pipeline's output goes: Supabase credentials and output names. */
export type EtlDestination = Readonly<{
  /** Values may be `undefined` so callers can pass env vars straight in. */
  supabase?: Readonly<{
    url: string | undefined;
    serviceRoleKey: string | undefined;
  }>;
  output: EtlOutput;
}>;

/** The stores the engine reads and writes through. */
export type EtlStores = Readonly<{
  listings: ListingsStore;
  /** Undefined when no bucket is configured. */
  objects: ObjectStore | undefined;
  /** Required when the config has `incremental`. */
  checkpoints?: CheckpointStore;
  /** Where runs are recorded. Omit to record nothing. */
  executions?: ExecutionStore;
  /** Where drives are recorded. Omit to write no drive and no `drive_id`. */
  drives?: DrivesStore;
}>;

/**
 * What a pipeline adds to support incremental runs. `_TDrive` is unused. It
 * keeps the type's parameters in step with `EtlEngineConfig`'s.
 */
export type EtlIncrementalConfig<_TDrive, TConnection> = Readonly<{
  /** Modification time, or creation time when the source has no other. */
  getConnectionTimestamp: (connection: TConnection) => Date;
}>;

/** Everything one pipeline gives the engine. */
export type EtlEngineConfig<
  TDrive,
  TConnection,
  TScope extends EtlScope = EtlScope,
> = EtlDestination &
  Readonly<{
    /** Written to `pipeline_name`. */
    name: string;
    /** Written to `api_service`. Required for `api_resource` relations. */
    service?: string;
    /** Replaces the Supabase-backed stores, for tests. */
    stores?: EtlStores;
    /** Replaces the system clock, for tests. */
    clock?: EtlClock;
    listDrives: () => PromisedOrValue<readonly TDrive[]>;
    /** Written to `api_base_url` on `api_resource` rows. */
    getDriveKey: (drive: TDrive) => string;
    /**
     * What the drives table records about a drive, such as its organization
     * labels. Omit to record each drive with no labels.
     */
    describeDrive?: (drive: TDrive) => EtlDriveDescription;
    /**
     * The drive's scopes, crawled in this order. Omit for one scope,
     * `all`, which leaves `TScope` at its default, `EtlScope`.
     */
    listScopes?: (drive: TDrive) => PromisedOrValue<readonly TScope[]>;
    /**
     * Pages of one scope's connections, oldest first when `incremental`
     * is set. Narrow to the scope at the source where it can.
     */
    extract: (args: {
      drive: TDrive;
      scope: TScope;
      window: EtlRunWindow;
      pipelineRunId: EtlPipelineRunId;
      /** Counters and timers this pipeline adds to the crawl's metrics. */
      metrics: EtlPipelineMetrics;
    }) => AsyncIterable<readonly TConnection[]>;
    /** Identifies a connection, so a repeat within one crawl is dropped. */
    getConnectionId: (connection: TConnection) => string;
    /** Returns only the scope's relations of one connection. */
    transform: (args: {
      drive: TDrive;
      scope: TScope;
      connection: TConnection;
      pipelineRunId: EtlPipelineRunId;
      /** Counters and timers this pipeline adds to the crawl's metrics. */
      metrics: EtlPipelineMetrics;
    }) => PromisedOrValue<readonly Relation[]>;
    /** Omit for a pipeline that only supports full runs. */
    incremental?: EtlIncrementalConfig<TDrive, TConnection>;
    /**
     * The formats this pipeline's listings cannot be loaded in a workspace,
     * usually from the shared ETL config file through
     * `getWorkspaceLoadabilityRules`. Omit to rule out no format.
     */
    workspaceLoadability?: EtlWorkspaceLoadabilityRules;
  }>;

/** How one crawl ended. `skipped` means the limit was reached first. */
export type EtlCrawlStatus = "ok" | "failed" | "skipped";

/**
 * What happened to one scope of one drive during a run. The counts and
 * `newestTimestamp` cover only pages that finished loading: when a crawl
 * fails partway through a page, rows that page already wrote are not
 * counted in `relationsWritten`. A drive that failed before its scopes
 * were known has one entry, with `scopeKey` `listScopes`.
 */
export type EtlCrawlReport = Readonly<{
  driveKey: string;
  scopeKey: string;
  window: EtlRunWindow;
  connectionsFetched: number;
  relationsWritten: number;
  relationsUnchanged: number;
  newestTimestamp: Date | undefined;
  status: EtlCrawlStatus;
  error?: string;
  /** When the crawl started and ended. */
  startedAt: Date;
  finishedAt: Date;
  /** The scope's checkpoint when the crawl started and when it ended. */
  checkpointBefore: Date | undefined;
  checkpointAfter: Date | undefined;
  /** The crawl's stage timings and the denominators that explain them. */
  metrics: EtlCrawlMetrics;
}>;

/** What happened during a run, one entry per crawl in crawl order. */
export type EtlRunReport = Readonly<{
  pipelineRunId: EtlPipelineRunId;
  mode: EtlRunMode;
  crawls: readonly EtlCrawlReport[];
  /** When the run started and ended. */
  startedAt: Date;
  finishedAt: Date;
  /** Milliseconds listing drives and their scopes, before any crawl. */
  setupMs: number;
}>;

/** One drive's live scope keys. */
export type EtlDriveScopes = Readonly<{
  driveKey: string;
  scopeKeys: readonly string[];
}>;

/** A pipeline's engine. */
export type EtlEngineInstance = Readonly<{
  /**
   * Crawls every scope of every drive and loads what changed, resolving to
   * the run's report when at least one crawl did not fail. A run that
   * throws after it started is recorded as failed.
   *
   * @throws Before listing drives, when `mode` is `incremental` on a
   * pipeline without `incremental` config, or `limit` is not an integer of 0
   * or more.
   * @throws Before listing drives, when no `stores` are given and
   * `supabase.url` or `supabase.serviceRoleKey` is missing.
   * @throws Before listing drives, when the config has `incremental` and
   * there is no checkpoint store.
   * @throws Whatever `listDrives` throws.
   * @throws EtlRunOptionsError when `scopes` is empty, holds an invalid key,
   * or names a scope no drive declares.
   * @throws EtlRunFailedError when every crawl failed.
   */
  run: (options: EtlRunOptions) => Promise<EtlRunReport>;
  /**
   * Lists each drive's live scope keys without crawling or touching any
   * store, so it needs no Supabase credentials.
   *
   * @throws Whatever `listDrives` throws, and when any drive's key or
   * scopes cannot be read or are invalid: a partial list would make live
   * scopes look retired.
   */
  listScopes: () => Promise<readonly EtlDriveScopes[]>;
}>;
