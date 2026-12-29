/**
 * Public and internal shared types for `CatalogReads` query builders,
 * ticket-scoped readers, and test dependency overrides.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Platform } from "$/platform/types/Platform.types";
import type { DatasetOnlyAuthorizationDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import type { LocationExecutorDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeTicket,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationBuilderDiscardGuard } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type {
  DefaultError,
  Query,
  QueryClient,
  QueryFunctionContext,
  QueryKey,
  QueryOptions,
} from "@tanstack/react-query";

/**
 * Shared TanStack query definition returned by `CatalogReads` location query
 * builders. Preserves exact generated client query keys while disabling disk
 * persistence and gating observer exposure against verified scope proofs.
 */
export type CatalogQuery<Data> = Readonly<{
  queryKey: QueryKey;
  queryFn: (context?: QueryFunctionContext) => Promise<Data>;
  meta: Readonly<{ persist: false }>;
  structuralSharing: false;
  staleTime: (query: Query<Data, DefaultError, Data, QueryKey>) => number;
  select: (data: Data) => Data | undefined;
  behavior: NonNullable<
    QueryOptions<Data, DefaultError, Data, QueryKey>["behavior"]
  >;
}>;

/**
 * Test dependency overrides accepted by `CatalogReads.setDependenciesForTest`.
 */
export type CatalogReadsTestDependencies = Readonly<{
  queryClient?: QueryClient;
  waitForPlatform?: () => Promise<Platform>;
  isOnline?: () => boolean;
  getDatasetById?: (
    options: Readonly<{ id: Dataset.Id; queryClient: QueryClient }>,
  ) => Promise<Dataset.T | undefined>;
  getDatasetColumns?: (
    datasetIds: readonly Dataset.Id[],
  ) => Promise<DatasetColumn.T[]>;
  getGeocodingBindingByDatasetId?: (
    params: Readonly<{ datasetId: Dataset.Id }>,
  ) => Promise<DatasetGeocodingBinding.T | undefined>;
  getFoundLocationsByDatasetId?: (
    params: Readonly<{ datasetId: Dataset.Id }>,
  ) => Promise<GeocodedAddress.T[]>;
  assertMembershipFn?: AuthorizeDatasetReadOptions["assertMembershipFn"];
  assertRelationsFn?: AuthorizeDatasetReadOptions["assertRelationsFn"];
}>;

/** Runtime dependency accessors shared by the location query builders. */
export type CatalogQueryBuilderRuntime = Readonly<{
  getQueryClient: () => QueryClient;
  getAuthDependencies: () => DatasetOnlyAuthorizationDependencies;
  getExecutorDependencies: () => LocationExecutorDependencies;
  readGeocodingBindingWithClient: (
    options: Readonly<{
      ticket: Readonly<LocationReadScopeTicket>;
      queryClient: QueryClient;
      excludeFoundQuery?: Query;
    }>,
  ) => Promise<DatasetGeocodingBinding.T | null>;
}>;

/** Options for authorizing a dataset-only builder read inside `queryFn`. */
export type AuthorizeQueryFnOptions = Readonly<{
  datasetId: Dataset.Id;
  queryClient: QueryClient;
  liveQuery: Query | undefined;
  kind: "binding" | "found";
  builderGuard: LocationBuilderDiscardGuard;
  authDependencies: DatasetOnlyAuthorizationDependencies;
}>;

/** Options for reusing a verified fresh snapshot after authorization passes. */
export type TryReuseFreshOptions = Readonly<{
  isExplicitRefetch: boolean;
  liveQuery: Query | undefined;
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision?: string | null;
  signal?: AbortSignal;
}>;

/** Options passed into dataset-only builder `queryFn` executors. */
export type RunBuilderQueryFnOptions = Readonly<{
  datasetId: Dataset.Id;
  queryKey: QueryKey;
  activeClient: QueryClient;
  signal?: AbortSignal;
  runtime: CatalogQueryBuilderRuntime;
}>;

/** Options for reading a dataset's binding inside `getFoundLocationsQuery`. */
export type ReadBindingForFoundOptions = Readonly<{
  ticket: Readonly<LocationReadScopeTicket>;
  activeClient: QueryClient;
  liveQuery: Query | undefined;
  builderGuard: LocationBuilderDiscardGuard;
  runtime: CatalogQueryBuilderRuntime;
}>;

/** Options for assembling a shared `CatalogQuery` definition. */
export type BuildSharedCatalogQueryOptions<Data> = Readonly<{
  datasetId: Dataset.Id;
  queryKey: QueryKey;
  kind: "binding" | "found";
  runtime: CatalogQueryBuilderRuntime;
  runQueryFn: (options: RunBuilderQueryFnOptions) => Promise<Data>;
}>;

/** Options for reusing or fetching found rows after binding verification. */
export type ReadOrReuseFoundRowsOptions = Readonly<{
  isExplicitRefetch: boolean;
  liveQuery: Query | undefined;
  activeClient: QueryClient;
  queryKey: QueryKey;
  ticket: Readonly<LocationReadScopeTicket>;
  binding: Readonly<DatasetGeocodingBinding.T>;
  signal?: AbortSignal;
  runtime: CatalogQueryBuilderRuntime;
}>;

/** Options for checking a fresh verified snapshot before a ticket fetch. */
export type FreshSnapshotLookupOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
}>;

/** Options for executing a ticket-scoped location snapshot read. */
export type TicketReadOptions<Data> = FreshSnapshotLookupOptions &
  Readonly<{
    executeFetch: (context: QueryFunctionContext) => Promise<Data>;
    buildDatasetQuery: () => CatalogQuery<Data>;
  }>;
