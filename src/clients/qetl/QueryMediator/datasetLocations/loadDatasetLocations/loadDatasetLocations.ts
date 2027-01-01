import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import { LocationCatalogBuilders } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/LocationCatalogBuilders";
import { LocationLoadAbortGuard } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/LocationLoadAbortGuard";
import { UNREAD_LOCATIONS_STAMP } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { Logger } from "@/utils/Logger";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type {
  DatasetLocationEntry,
  DatasetLocationsCatalog,
  DatasetLocationSnapshotProofs,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/LocationCatalogBuilders";
import type { BatchAbortGuard } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/LocationLoadAbortGuard";

export type {
  DatasetLocationsCatalog,
  DatasetLocationSnapshotProofs,
  DatasetLocationState,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/LocationCatalogBuilders";

type DegradedLocationState = "unread-settings" | "broken" | "unread-rows";

type LoadBoundDatasetLocationOptions = Readonly<{
  datasetId: string;
  ticket: LocationReadScopeTicket;
  binding: DatasetGeocodingBinding.T;
  bindingProof: LocationSnapshotConsumptionProof;
  columns: ReadonlyArray<Readonly<DatasetColumn.T>> | undefined;
  batchGuard: BatchAbortGuard;
}>;

function _logSkippedJoin(
  options: Readonly<{ datasetId: string; state: DegradedLocationState }>,
): void {
  Logger.warn("Skipping dataset location join", {
    datasetId: options.datasetId,
    state: options.state,
  });
}

type HandleBoundFoundErrorOptions = Readonly<{
  error: unknown;
  datasetId: string;
  ticket: LocationReadScopeTicket;
  binding: DatasetGeocodingBinding.T;
  locationColumns: DatasetLocationColumns;
  snapshotProofs: DatasetLocationSnapshotProofs;
  batchGuard: BatchAbortGuard;
}>;

function _onBoundFoundError(
  options: HandleBoundFoundErrorOptions,
): DatasetLocationEntry {
  LocationLoadAbortGuard.rethrowIfLocationLoadAborted({
    error: options.error,
    datasetId: options.ticket.datasetId,
    batchGuard: options.batchGuard,
  });
  _logSkippedJoin({ datasetId: options.datasetId, state: "unread-rows" });
  return {
    datasetId: options.datasetId,
    state: "unread-rows",
    binding: options.binding,
    locationColumns: options.locationColumns,
    stamp: UNREAD_LOCATIONS_STAMP,
    snapshotProofs: options.snapshotProofs,
  };
}

type ReadBoundFoundOptions = Readonly<{
  datasetId: string;
  ticket: LocationReadScopeTicket;
  binding: DatasetGeocodingBinding.T;
  bindingProof: LocationSnapshotConsumptionProof;
  locationColumns: DatasetLocationColumns;
  batchGuard: BatchAbortGuard;
}>;

async function _readFoundAndBuildEntry(
  options: ReadBoundFoundOptions,
): Promise<DatasetLocationEntry> {
  const { datasetId, ticket, binding, bindingProof, locationColumns } = options;
  const bindingOnlyProofs = Object.freeze({ bindingProof });
  try {
    const found = await CatalogReads.readFoundLocationsWithProof(
      ticket,
      binding,
    );
    options.batchGuard.assertCurrent();
    const snapshotProofs = Object.freeze({
      bindingProof,
      ...(found.proof === undefined ? {} : { foundProof: found.proof }),
    });
    return await LocationCatalogBuilders.buildReadyLocationEntry({
      datasetId,
      binding,
      locationColumns,
      addresses: found.rows,
      snapshotProofs,
    });
  } catch (error) {
    return _onBoundFoundError({
      ...options,
      error,
      snapshotProofs: bindingOnlyProofs,
    });
  }
}

async function _loadBoundDatasetLocation(
  options: LoadBoundDatasetLocationOptions,
): Promise<DatasetLocationEntry> {
  const { datasetId, ticket, binding, bindingProof, columns, batchGuard } =
    options;
  const matchedColumns =
    columns === undefined
      ? undefined
      : getDatasetLocationColumns({ binding, columns });
  if (matchedColumns === undefined) {
    _logSkippedJoin({ datasetId, state: "broken" });
    return {
      datasetId,
      state: "broken",
      binding,
      snapshotProofs: Object.freeze({ bindingProof }),
    };
  }
  const locationColumns =
    LocationCatalogBuilders.freezeLocationColumns(matchedColumns);
  batchGuard.assertCurrent();
  return await _readFoundAndBuildEntry({
    datasetId,
    ticket,
    binding,
    bindingProof,
    locationColumns,
    batchGuard,
  });
}

type BindingRead = Readonly<{
  binding: DatasetGeocodingBinding.T | null;
  proof: LocationSnapshotConsumptionProof;
}>;

/**
 * Reads location settings, starting over when a browser reconnect or desktop
 * mirror refresh cancels the read, so the load never mistakes that for
 * settings it could not read. Every other failure is thrown.
 */
async function _readBindingAcrossCatalogRefreshes(
  ticket: LocationReadScopeTicket,
): Promise<BindingRead> {
  let wasCatalogRefreshed = false;
  const unsubscribe = LocationReadScope.subscribe((event) => {
    if (event.scope === "catalog") {
      wasCatalogRefreshed = true;
    }
  });
  try {
    return await CatalogReads.readGeocodingBindingWithProof(ticket);
  } catch (error) {
    if (
      !wasCatalogRefreshed ||
      LocationLoadAbortGuard.isFatalLocationError(error)
    ) {
      throw error;
    }
  } finally {
    unsubscribe();
  }
  return await _readBindingAcrossCatalogRefreshes(ticket);
}

async function _readBindingOrDegrade(
  options: Readonly<{
    datasetId: string;
    ticket: LocationReadScopeTicket;
    batchGuard: BatchAbortGuard;
  }>,
): Promise<
  | Readonly<{
      ok: true;
      binding: DatasetGeocodingBinding.T | null;
      bindingProof: LocationSnapshotConsumptionProof;
    }>
  | Readonly<{ ok: false; entry: DatasetLocationEntry }>
> {
  const { datasetId, ticket, batchGuard } = options;
  try {
    const { binding, proof } = await _readBindingAcrossCatalogRefreshes(ticket);
    return { ok: true, binding, bindingProof: proof };
  } catch (error) {
    LocationLoadAbortGuard.rethrowIfLocationLoadAborted({
      error,
      datasetId: ticket.datasetId,
      batchGuard,
    });
    _logSkippedJoin({ datasetId, state: "unread-settings" });
    return { ok: false, entry: { datasetId, state: "unread-settings" } };
  }
}

async function _loadSingleDatasetLocation(
  options: Readonly<{
    datasetId: string;
    ticket: LocationReadScopeTicket;
    columns: ReadonlyArray<Readonly<DatasetColumn.T>> | undefined;
    batchGuard: BatchAbortGuard;
  }>,
): Promise<DatasetLocationEntry> {
  const { datasetId, ticket, columns, batchGuard } = options;
  batchGuard.assertCurrent();
  const bindingRead = await _readBindingOrDegrade({
    datasetId,
    ticket,
    batchGuard,
  });
  if (!bindingRead.ok) {
    return bindingRead.entry;
  }
  batchGuard.assertCurrent();
  const { binding, bindingProof } = bindingRead;
  if (binding === null) {
    return {
      datasetId,
      state: "unbound",
      snapshotProofs: Object.freeze({ bindingProof }),
    };
  }
  if (
    binding.datasetId !== ticket.datasetId ||
    binding.workspaceId !== ticket.workspaceId
  ) {
    _logSkippedJoin({ datasetId, state: "unread-settings" });
    return { datasetId, state: "unread-settings" };
  }
  return await _loadBoundDatasetLocation({
    datasetId,
    ticket,
    binding,
    bindingProof,
    columns,
    batchGuard,
  });
}

/** Empty frozen catalog returned when a query names no dataset tickets. */
export const NO_DATASET_LOCATIONS: DatasetLocationsCatalog = Object.freeze({
  bindingByDatasetId: Object.freeze({}),
  locationColumnsByDatasetId: Object.freeze({}),
  locationJoinByDatasetId: Object.freeze({}),
  stampByDatasetId: Object.freeze({}),
  stateByDatasetId: Object.freeze({}),
  snapshotProofsByDatasetId: Object.freeze({}),
});

/**
 * Reads one coherent location catalog for every named dataset in a workspace
 * query from its verified `LocationReadScopeTicket` and column catalog.
 *
 * Used by `loadColumnReplacements` and query relation loading to keep known
 * binding IDs, build validated DuckDB location joins and projection stamps,
 * degrade ordinary errors per dataset, and abort on scope or access denials.
 */
export async function loadDatasetLocations(
  options: Readonly<{
    tickets: Readonly<Record<string, LocationReadScopeTicket>>;
    columns: ReadonlyArray<Readonly<DatasetColumn.T>> | undefined;
  }>,
): Promise<DatasetLocationsCatalog> {
  const ticketEntries = LocationCatalogBuilders.validateLocationLoadTickets(
    options.tickets,
  );
  if (ticketEntries.length === 0) {
    return NO_DATASET_LOCATIONS;
  }
  const batchGuard =
    LocationLoadAbortGuard.createBatchAbortGuard(ticketEntries);
  const entries = await Promise.all(
    ticketEntries.map(([datasetId, ticket]) => {
      return _loadSingleDatasetLocation({
        datasetId,
        ticket,
        columns: options.columns,
        batchGuard,
      });
    }),
  );
  batchGuard.assertCurrent();
  return LocationCatalogBuilders.makeDatasetLocationsCatalogFromEntries(
    entries,
  );
}
