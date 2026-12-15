import {
  createCrawlMetricsRecorder,
  SYSTEM_CLOCK,
} from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import { createWriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import { EtlTransientStoreError } from "@etl/stores/EtlTransientStoreError";
import type {
  ApiResourceRelation,
  EtlClock,
  EtlPipelineRunId,
  EtlStores,
  PipelineParquetRelation,
  Relation,
  RelationColumn,
} from "@etl/EtlEngine/EtlEngine.types";
import type { LoadRelationsPageContext } from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";
import type { WriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type { ListingsStore } from "@etl/stores/EtlStores.types";

/** Deterministic pipeline run UUID shared across `loadRelationsPage` tests. */
export const RUN_ID =
  "00000000-0000-4000-8000-000000000001" as EtlPipelineRunId;

/** Default single-column fixture (`a`) attached to test API relations. */
export const COLUMN_A: RelationColumn = {
  name: "a",
  originalDataType: "text",
  castDataType: "VARCHAR",
};

/** Second column fixture (`b`) used to test relation column diffs. */
export const COLUMN_B: RelationColumn = {
  name: "b",
  originalDataType: "text",
  castDataType: "VARCHAR",
};

/** A clock whose `sleep` returns at once, recording each wait. */
export function createNoWaitClock(sleeps: number[] = []): EtlClock {
  return {
    ...SYSTEM_CLOCK,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  };
}

/** Creates a write throttle backed by a no-wait recording clock. */
export function createNoWaitThrottle(sleeps: number[] = []): WriteThrottle {
  return createWriteThrottle({ clock: createNoWaitClock(sleeps) });
}

/**
 * A throttle whose budget never moves and which never retries, for tests of
 * how a page is split into writes.
 */
export function createFixedBudgetThrottle(byteBudget: number): WriteThrottle {
  return {
    getByteBudget: () => {
      return byteBudget;
    },
    timeWrite: (write) => {
      return write();
    },
    waitAfterFailure: async (error) => {
      throw error;
    },
    retryTransient: (request) => {
      return request();
    },
  };
}

/** Builds a transient statement-timeout store error fixture. */
export function createTransientError(): EtlTransientStoreError {
  return new EtlTransientStoreError("statement timeout", {
    status: 500,
    code: "57014",
    cause: undefined,
  });
}

type CreateFailingListingsStoreOptions<TMethod extends keyof ListingsStore> = {
  listings: ListingsStore;
  method: TMethod;
  failures: number;
  error: () => Error;
};

/**
 * Wraps a listings store so its next `failures` calls of `method` throw
 * `error` before reaching it.
 */
export function createFailingListingsStore<TMethod extends keyof ListingsStore>(
  args: CreateFailingListingsStoreOptions<TMethod>,
): ListingsStore {
  let failuresLeft = args.failures;
  const method = args.listings[args.method] as (
    ...callArgs: unknown[]
  ) => Promise<unknown>;
  return {
    ...args.listings,
    [args.method]: async (...callArgs: unknown[]) => {
      if (failuresLeft > 0) {
        failuresLeft -= 1;
        throw args.error();
      }
      return await method(...callArgs);
    },
  };
}

/** Creates a `LoadRelationsPageContext` fixture with optional overrides. */
export function createLoadPageContext(
  stores: EtlStores,
  overrides: Partial<LoadRelationsPageContext> = {},
): LoadRelationsPageContext {
  return {
    pipelineName: "socrata",
    pipelineRunId: RUN_ID,
    service: "socrata",
    driveKey: "https://data.cityofnewyork.us",
    driveId: undefined,
    syncedAt: new Date("2026-10-20T12:00:00.000Z"),
    stores,
    bucket: undefined,
    scopeKey: "all",
    metrics: createCrawlMetricsRecorder(SYSTEM_CLOCK),
    writeThrottle: createNoWaitThrottle(),
    ...overrides,
  };
}

/** Builds a single API resource relation fixture. */
export function buildApiRelation(
  index: number,
  overrides: Partial<ApiResourceRelation> = {},
): ApiResourceRelation {
  const id = `ds-${String(index).padStart(3, "0")}`;
  return {
    kind: "api_resource",
    externalDatasetId: id,
    apiResourceId: id,
    apiResourceFormat: "CSV",
    displayName: `Dataset ${index}`,
    organization1Name: "City of New York",
    sourceUpdatedAt: new Date(Date.UTC(2026, 9, 1, 0, index)),
    columns: [COLUMN_A],
    ...overrides,
  };
}

/** Builds a pipeline Parquet relation fixture pointing at `csvPath`. */
export function buildParquetRelation(csvPath: string): PipelineParquetRelation {
  return {
    kind: "pipeline_parquet",
    externalDatasetId: "WDICSV",
    tableBaseName: "WDICSV",
    csvPath,
    csvColumns: [],
    displayName: "WDI",
    organization1Name: "World Bank",
    sourceUpdatedAt: undefined,
  };
}

/** Builds `count` distinct relation column fixtures. */
export function buildColumns(count: number): RelationColumn[] {
  return Array.from({ length: count }, (_, index) => {
    return { ...COLUMN_A, name: `column_${index}` };
  });
}

/** Builds `count` distinct API relation fixtures. */
export function buildApiRelations(count: number): Relation[] {
  return Array.from({ length: count }, (_, index) => {
    return buildApiRelation(index);
  });
}
