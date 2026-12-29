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
import type {
  DefaultError,
  Query,
  QueryBehavior,
  QueryClient,
  QueryFunctionContext,
  QueryKey,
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
  behavior: QueryBehavior<Data, DefaultError, Data, QueryKey>;
}>;

/** Test dependency overrides accepted by `CatalogReads.setDependenciesForTest`. */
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
