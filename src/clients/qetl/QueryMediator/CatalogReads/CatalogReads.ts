import { getIsOnline } from "@avandar/browser-utils";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  executeBindingRead,
  executeFoundLocationsRead,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import {
  buildFoundLocationsQuery,
  buildGeocodingBindingQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsQueryBuilders";
import { readScopedLocationSnapshot } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsScopedSnapshot";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import {
  EMPTY_FOUND_LOCATIONS,
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { readDatasetColumnsWithFallback } from "@/clients/qetl/QueryMediator/CatalogReads/readDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  CatalogQuery,
  CatalogReadsTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query, QueryClient } from "@tanstack/react-query";

export type {
  CatalogQuery,
  CatalogReadsTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";

/** Binding value paired with its frozen consumption proof. */
export type GeocodingBindingReadWithProof = Readonly<{
  binding: DatasetGeocodingBinding.T | null;
  proof: LocationSnapshotConsumptionProof;
}>;

/** Found-location rows paired with their optional frozen consumption proof. */
export type FoundLocationsReadWithProof = Readonly<{
  rows: GeocodedAddress.T[];
  proof: LocationSnapshotConsumptionProof | undefined;
}>;

let testDependencies: CatalogReadsTestDependencies = {};

function _getQueryClient(): QueryClient {
  return testDependencies.queryClient ?? getScopeDependencies().queryClient;
}

function _getExecutorDependencies() {
  return {
    isOnline: testDependencies.isOnline ?? getIsOnline,
    readBindingByDatasetId:
      testDependencies.getGeocodingBindingByDatasetId ??
      ((params: Readonly<{ datasetId: Dataset.Id }>) => {
        return DatasetGeocodingBindingClient.getByDatasetId(params);
      }),
    readFoundLocationsByDatasetId:
      testDependencies.getFoundLocationsByDatasetId ??
      ((params: Readonly<{ datasetId: Dataset.Id }>) => {
        return GeocodedAddressClient.getAllByDatasetId(params);
      }),
  };
}

function _getAuthDependencies() {
  return {
    waitForPlatform: testDependencies.waitForPlatform ?? waitForPlatform,
    getDatasetById: testDependencies.getDatasetById,
    assertMembershipFn: testDependencies.assertMembershipFn,
    assertRelationsFn: testDependencies.assertRelationsFn,
  };
}

async function _readGeocodingBindingWithProofAndClient(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    queryClient: QueryClient;
    excludeFoundQuery?: Query;
  }>,
): Promise<GeocodingBindingReadWithProof> {
  const { ticket, queryClient, excludeFoundQuery } = options;
  const queryKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
    datasetId: ticket.datasetId,
  });
  const snapshot =
    await readScopedLocationSnapshot<DatasetGeocodingBinding.T | null>({
      queryClient,
      queryKey,
      kind: "binding",
      ticket,
      bindingRevision: null,
      buildDatasetQuery: () => {
        return _getGeocodingBindingQuery(ticket.datasetId);
      },
      executeFetch: (context) => {
        return executeBindingRead({
          queryClient: context.client,
          queryKey,
          ticket,
          signal: context.signal,
          excludeFoundQuery,
          dependencies: _getExecutorDependencies(),
        });
      },
    });
  return { binding: snapshot.value, proof: snapshot.proof };
}

async function _readGeocodingBindingWithClient(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    queryClient: QueryClient;
    excludeFoundQuery?: Query;
  }>,
): Promise<DatasetGeocodingBinding.T | null> {
  const result = await _readGeocodingBindingWithProofAndClient(options);
  return result.binding;
}

async function _readBoundFoundLocationsWithProof(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    binding: Readonly<DatasetGeocodingBinding.T>;
    queryClient: QueryClient;
  }>,
): Promise<FoundLocationsReadWithProof> {
  const { ticket, binding, queryClient } = options;
  const validatedBinding = LocationSnapshots.validateAndFreezeBinding({
    binding,
    ticket,
  })!;
  const queryKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
    datasetId: ticket.datasetId,
  });
  const snapshot = await readScopedLocationSnapshot<GeocodedAddress.T[]>({
    queryClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision: getGeocodingBindingRevision(validatedBinding),
    buildDatasetQuery: () => {
      return _getFoundLocationsQuery(ticket.datasetId);
    },
    executeFetch: (context) => {
      return executeFoundLocationsRead({
        queryClient: context.client,
        queryKey,
        ticket,
        binding: validatedBinding,
        signal: context.signal,
        dependencies: _getExecutorDependencies(),
      });
    },
  });
  return { rows: snapshot.value, proof: snapshot.proof };
}

async function _readFoundLocationsWithProofAndClient(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    binding: Readonly<DatasetGeocodingBinding.T> | null;
    queryClient: QueryClient;
  }>,
): Promise<FoundLocationsReadWithProof> {
  const { ticket, binding, queryClient } = options;
  LocationReadScope.assertCurrent(ticket);
  LocationSnapshots.ensureObserved(queryClient);
  if (binding === null || binding === undefined) {
    LocationSnapshots.clearFoundQueriesForUnboundDataset({
      queryClient,
      datasetId: ticket.datasetId,
      ticket,
    });
    return { rows: EMPTY_FOUND_LOCATIONS, proof: undefined };
  }
  return await _readBoundFoundLocationsWithProof({
    ticket,
    binding,
    queryClient,
  });
}

const builderRuntime = {
  getQueryClient: _getQueryClient,
  getAuthDependencies: _getAuthDependencies,
  getExecutorDependencies: _getExecutorDependencies,
  readGeocodingBindingWithClient: _readGeocodingBindingWithClient,
};

function _getGeocodingBindingQuery(
  datasetId: Dataset.Id,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  return buildGeocodingBindingQuery({ datasetId, runtime: builderRuntime });
}

function _getFoundLocationsQuery(
  datasetId: Dataset.Id,
): CatalogQuery<GeocodedAddress.T[]> {
  return buildFoundLocationsQuery({ datasetId, runtime: builderRuntime });
}

/**
 * Shared authorized catalog readers for dataset columns, location settings,
 * and complete found-location snapshots.
 *
 * Used by query runners, `loadColumnReplacements`, and React location screens
 * so every reader shares one validated TanStack Query cache entry per exact
 * scope without disk persistence or cross-user leakage.
 */
export const CatalogReads = {
  /** Builds guarded query options for a dataset's location settings. */
  getGeocodingBindingQuery: _getGeocodingBindingQuery,
  /** Builds guarded TanStack query options for a dataset's found locations. */
  getFoundLocationsQuery: _getFoundLocationsQuery,
  /** Reads validated location settings under an authorized scope ticket. */
  readGeocodingBinding: (
    ticket: Readonly<LocationReadScopeTicket>,
  ): Promise<DatasetGeocodingBinding.T | null> => {
    return _readGeocodingBindingWithClient({
      ticket,
      queryClient: _getQueryClient(),
    });
  },
  /** Reads validated location settings and their consumption proof. */
  readGeocodingBindingWithProof: (
    ticket: Readonly<LocationReadScopeTicket>,
  ): Promise<GeocodingBindingReadWithProof> => {
    return _readGeocodingBindingWithProofAndClient({
      ticket,
      queryClient: _getQueryClient(),
    });
  },
  /** Reads a dataset's validated found locations under an authorized ticket. */
  readFoundLocations: async (
    ticket: Readonly<LocationReadScopeTicket>,
    binding: Readonly<DatasetGeocodingBinding.T> | null,
  ): Promise<GeocodedAddress.T[]> => {
    const result = await _readFoundLocationsWithProofAndClient({
      ticket,
      binding,
      queryClient: _getQueryClient(),
    });
    return result.rows;
  },
  /** Reads validated found locations and their consumption proof. */
  readFoundLocationsWithProof: (
    ticket: Readonly<LocationReadScopeTicket>,
    binding: Readonly<DatasetGeocodingBinding.T> | null,
  ): Promise<FoundLocationsReadWithProof> => {
    return _readFoundLocationsWithProofAndClient({
      ticket,
      binding,
      queryClient: _getQueryClient(),
    });
  },
  /** Reads dataset columns with optional cache fallback on failure. */
  readDatasetColumns: (
    datasetIds: readonly Dataset.Id[],
    options?: Readonly<{ allowStaleFallback?: boolean }>,
  ): Promise<DatasetColumn.T[] | undefined> => {
    return readDatasetColumnsWithFallback({
      datasetIds,
      queryClient: _getQueryClient(),
      allowStaleFallback: options?.allowStaleFallback,
      readOverride: testDependencies.getDatasetColumns,
    });
  },
  /** Overrides runtime collaborators for deterministic tests. */
  setDependenciesForTest: (overrides: CatalogReadsTestDependencies): void => {
    testDependencies = { ...testDependencies, ...overrides };
  },
  /** Resets module dependency overrides and snapshot state between tests. */
  resetForTest: (): void => {
    testDependencies = {};
    LocationSnapshots.resetForTest();
  },
};
