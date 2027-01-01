import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { readNullableDatasetById } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import { CollectAddressChainsPolicyHelpers } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/CollectAddressChainsPolicyHelpers";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type {
  QetlRunnerOptions,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Validated dataset catalog, active binding revision, active-selection match
 * flag, and unambiguous needed-column specification for address collection.
 */
export type ValidatedCollectorCatalog = Readonly<{
  binding: DatasetGeocodingBinding.T | null;
  bindingRevision: string | null;
  bindingProof: LocationSnapshotConsumptionProof;
  matchesActiveBinding: boolean;
  neededColumnsForLoad: readonly string[] | "all";
}>;

async function _readAuthorizedPhysicalDataset(
  options: Readonly<{
    runnerOptions: Readonly<QetlRunnerOptions>;
    auth: WorkspaceRunnerAuthorization;
    ticket: Readonly<LocationReadScopeTicket>;
  }>,
): Promise<Dataset.T> {
  const { runnerOptions, auth, ticket } = options;
  const workspaceAuthRevocationEpochBefore =
    LocationReadScope.getWorkspaceAuthRevocationEpoch();
  const dataset = await readNullableDatasetById({
    datasetId: ticket.datasetId,
    queryClient: AvaQueryClient,
  });
  CollectAddressChainsPolicyHelpers.assertCurrentPrincipalAndScope({
    runnerOptions,
    auth,
    ticket,
  });
  if (
    LocationReadScope.getWorkspaceAuthRevocationEpoch() !==
    workspaceAuthRevocationEpochBefore
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (
    dataset === undefined ||
    dataset.id !== ticket.datasetId ||
    dataset.workspaceId !== auth.workspaceId
  ) {
    LocationReadScope.revoke(ticket.datasetId);
    throw new WorkspaceRelationsDeniedError({
      workspaceId: auth.workspaceId,
      deniedDatasetIds: [ticket.datasetId],
    });
  }
  if (dataset.sourceType === "virtual") {
    throw new Error(
      "Address chain collection does not support virtual datasets",
    );
  }
  return dataset;
}

function _countPhysicalOriginalNames(
  options: Readonly<{
    scopedColumns: readonly DatasetColumn.T[];
    binding: DatasetGeocodingBinding.T | null;
  }>,
): ReadonlyMap<string, number> {
  const storedColumns = getStoredDatasetColumns({
    columns: options.scopedColumns,
    binding: options.binding,
  });
  const counts = new Map<string, number>();
  storedColumns.forEach((column) => {
    if (column.dictionaryBindingId === undefined) {
      const priorCount = counts.get(column.originalName) ?? 0;
      counts.set(column.originalName, priorCount + 1);
    }
  });
  return counts;
}

function _assertSelectedNamesArePhysical(
  options: Readonly<{
    selectedNames: readonly string[];
    physicalNameCounts: ReadonlyMap<string, number>;
  }>,
): void {
  const allPhysical = options.selectedNames.every((originalName) => {
    return options.physicalNameCounts.get(originalName) === 1;
  });
  if (!allPhysical) {
    throw new Error(
      "Selected address columns must match physical stored dataset columns",
    );
  }
}

function _getValidBoundLocationColumns(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T | null;
    scopedColumns: readonly DatasetColumn.T[];
  }>,
): DatasetLocationColumns | undefined {
  const { binding, scopedColumns } = options;
  if (
    binding === null ||
    binding.addressColumnIds.length === 0 ||
    binding.addressColumnIds.length > MAX_ADDRESS_COLUMNS
  ) {
    return undefined;
  }
  const locationColumns = getDatasetLocationColumns({
    binding,
    columns: scopedColumns,
  });
  if (locationColumns === undefined) {
    return undefined;
  }
  const columnsById = new Map<string, DatasetColumn.T>(
    scopedColumns.map((column) => {
      return [column.id, column] as const;
    }),
  );
  const allInputsPhysical = binding.addressColumnIds.every((columnId) => {
    return columnsById.get(columnId)?.dictionaryBindingId === undefined;
  });
  return allInputsPhysical ? locationColumns : undefined;
}

function _matchesOrderedSelection(
  options: Readonly<{
    boundLocationColumns: DatasetLocationColumns | undefined;
    selectedNames: readonly string[];
  }>,
): boolean {
  const { boundLocationColumns, selectedNames } = options;
  if (boundLocationColumns === undefined) {
    return false;
  }
  const savedNames = boundLocationColumns.addressColumnOriginalNames;
  return (
    savedNames.length === selectedNames.length &&
    savedNames.every((savedName, index) => {
      return savedName === selectedNames[index];
    })
  );
}

function _hasAliasOrOutputCollision(
  options: Readonly<{
    scopedColumns: readonly DatasetColumn.T[];
    selectedNames: readonly string[];
    binding: DatasetGeocodingBinding.T | null;
  }>,
): boolean {
  const { scopedColumns, selectedNames, binding } = options;
  const outputIds =
    binding === null
      ? new Set<string>()
      : new Set<string>([
          binding.latitudeColumnId,
          binding.longitudeColumnId,
          binding.matchColumnId,
        ]);
  return selectedNames.some((storedName) => {
    return scopedColumns.some((column) => {
      if (
        outputIds.has(column.id) &&
        (column.name === storedName || column.originalName === storedName)
      ) {
        return true;
      }
      return column.name === storedName && column.originalName !== storedName;
    });
  });
}

function _getNeededColumnsForLoad(
  options: Readonly<{
    scopedColumns: readonly DatasetColumn.T[];
    selectedNames: readonly string[];
    binding: DatasetGeocodingBinding.T | null;
    boundLocationColumns: DatasetLocationColumns | undefined;
  }>,
): readonly string[] | "all" {
  const { scopedColumns, selectedNames, binding, boundLocationColumns } =
    options;
  if (_hasAliasOrOutputCollision({ scopedColumns, selectedNames, binding })) {
    return "all";
  }
  const locationState =
    binding === null
      ? "unbound"
      : boundLocationColumns === undefined
        ? "broken"
        : "ready";
  const mappedColumns = getParquetColumnNamesFromNeeded({
    datasetColumns: scopedColumns,
    needed: selectedNames,
    locationColumns: boundLocationColumns,
    locationBinding: binding,
    locationState,
  });
  if (mappedColumns === "all" || !coversColumns(mappedColumns, selectedNames)) {
    return "all";
  }
  return [...selectedNames];
}

function _buildValidatedCatalogResult(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T | null;
    bindingProof: LocationSnapshotConsumptionProof;
    scopedColumns: readonly DatasetColumn.T[];
    selectedNames: readonly string[];
  }>,
): ValidatedCollectorCatalog {
  const { binding, bindingProof, scopedColumns, selectedNames } = options;
  const physicalNameCounts = _countPhysicalOriginalNames({
    scopedColumns,
    binding,
  });
  _assertSelectedNamesArePhysical({ selectedNames, physicalNameCounts });
  const boundLocationColumns = _getValidBoundLocationColumns({
    binding,
    scopedColumns,
  });
  return {
    binding,
    bindingRevision: LocationSnapshots.getBindingRevision(binding),
    bindingProof,
    matchesActiveBinding: _matchesOrderedSelection({
      boundLocationColumns,
      selectedNames,
    }),
    neededColumnsForLoad: _getNeededColumnsForLoad({
      scopedColumns,
      selectedNames,
      binding,
      boundLocationColumns,
    }),
  };
}

/**
 * Reads the authorized dataset, complete column catalog, and current location
 * settings, validates that `selectedNames` match physical stored inputs (never
 * generated outputs, kept copies, or missing columns), and computes the
 * unambiguous column request needed for DuckDB loading.
 *
 * Called by `collectAddressChains` before acquiring the DuckDB lease so
 * catalog-proven input loss rejects with zero SQL.
 */
export async function readValidatedCollectorCatalog(
  options: Readonly<{
    runnerOptions: Readonly<QetlRunnerOptions>;
    auth: WorkspaceRunnerAuthorization;
    ticket: Readonly<LocationReadScopeTicket>;
    selectedNames: readonly string[];
  }>,
): Promise<ValidatedCollectorCatalog> {
  const { runnerOptions, auth, ticket, selectedNames } = options;
  await _readAuthorizedPhysicalDataset({ runnerOptions, auth, ticket });
  const allColumns = await CatalogReads.readDatasetColumns([ticket.datasetId], {
    allowStaleFallback: false,
  });
  CollectAddressChainsPolicyHelpers.assertCurrentPrincipalAndScope({
    runnerOptions,
    auth,
    ticket,
  });
  if (allColumns === undefined) {
    throw new Error(
      "Failed to read dataset column catalog for address chain collection",
    );
  }
  const { binding, proof: bindingProof } =
    await CatalogReads.readGeocodingBindingWithProof(ticket);
  CollectAddressChainsPolicyHelpers.assertCurrentPrincipalAndScope({
    runnerOptions,
    auth,
    ticket,
  });
  const scopedColumns = allColumns.filter((column) => {
    return (
      column.datasetId === ticket.datasetId &&
      column.workspaceId === auth.workspaceId
    );
  });
  return _buildValidatedCatalogResult({
    binding,
    bindingProof,
    scopedColumns,
    selectedNames,
  });
}
