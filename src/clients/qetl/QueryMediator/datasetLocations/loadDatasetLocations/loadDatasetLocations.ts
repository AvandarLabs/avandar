import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import {
  LocationLookup,
  UNREAD_LOCATIONS_STAMP,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { Logger } from "@/utils/Logger";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";

/**
 * Per-dataset status of location catalog resolution for one workspace query.
 *
 * - `unbound`: confirmed to have no location settings.
 * - `unread-settings`: location settings failed with an ordinary error.
 * - `broken`: location settings were read, but required input or output
 *   columns are missing or drifted in the dataset column catalog.
 * - `unread-rows`: settings and columns are valid, but found locations failed
 *   with an ordinary transport or validation error.
 * - `ready`: settings, columns, and found locations (including an empty list)
 *   are validated and ready to join.
 */
export type DatasetLocationState =
  | "unbound"
  | "unread-settings"
  | "broken"
  | "unread-rows"
  | "ready";

/**
 * Coherent per-dataset location settings, validated column names, DuckDB join
 * specifications, projection stamps, and safe condition states for one
 * workspace query.
 *
 * Consumed by `loadColumnReplacements` and query relation loading so physical
 * column filtering, projection keys, and joined view loads act on one
 * validated snapshot per dataset.
 */
export type DatasetLocationsCatalog = Readonly<{
  bindingByDatasetId: Readonly<Record<string, DatasetGeocodingBinding.T>>;
  locationColumnsByDatasetId: Readonly<Record<string, DatasetLocationColumns>>;
  locationJoinByDatasetId: Readonly<Record<string, DuckDbLocationJoin>>;
  stampByDatasetId: Readonly<Record<string, string>>;
  stateByDatasetId: Readonly<Record<string, DatasetLocationState>>;
}>;

/** Empty frozen catalog returned when a query names no dataset tickets. */
export const NO_DATASET_LOCATIONS: DatasetLocationsCatalog = Object.freeze({
  bindingByDatasetId: Object.freeze({}),
  locationColumnsByDatasetId: Object.freeze({}),
  locationJoinByDatasetId: Object.freeze({}),
  stampByDatasetId: Object.freeze({}),
  stateByDatasetId: Object.freeze({}),
});

type TicketEntry = readonly [string, LocationReadScopeTicket];

type DatasetLocationEntry = Readonly<{
  datasetId: string;
  state: DatasetLocationState;
  binding?: DatasetGeocodingBinding.T;
  locationColumns?: DatasetLocationColumns;
  locationJoin?: DuckDbLocationJoin;
  stamp?: string;
}>;

type DegradedLocationState = "unread-settings" | "broken" | "unread-rows";

function _rethrowIfAborted(
  options: Readonly<{ error: unknown; ticket: LocationReadScopeTicket }>,
): void {
  const { error, ticket } = options;
  if (
    error instanceof LocationReadScopeError ||
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError
  ) {
    throw error;
  }
  LocationReadScope.assertCurrent(ticket);
}

function _logSkippedJoin(
  options: Readonly<{ datasetId: string; state: DegradedLocationState }>,
): void {
  Logger.warn("Skipping dataset location join", {
    datasetId: options.datasetId,
    state: options.state,
  });
}

function _validateTicketEntries(
  tickets: Readonly<Record<string, LocationReadScopeTicket>>,
): readonly TicketEntry[] {
  const entries = Object.entries(tickets);
  let expectedUserId: string | undefined;
  let expectedWorkspaceId: string | undefined;
  entries.forEach(([datasetId, ticket]) => {
    if (ticket === undefined || ticket === null) {
      throw new LocationReadScopeError("missing-identity");
    }
    LocationReadScope.assertCurrent(ticket);
    if (datasetId !== ticket.datasetId) {
      throw new LocationReadScopeError("missing-identity");
    }
    if (expectedUserId === undefined) {
      expectedUserId = ticket.userId;
      expectedWorkspaceId = ticket.workspaceId;
      return;
    }
    if (ticket.userId !== expectedUserId) {
      throw new LocationReadScopeError("owner-mismatch");
    }
    if (ticket.workspaceId !== expectedWorkspaceId) {
      throw new LocationReadScopeError("workspace-epoch-mismatch");
    }
  });
  return entries;
}

function _freezeLocationColumns(
  locationColumns: DatasetLocationColumns,
): DatasetLocationColumns {
  return Object.freeze({
    addressColumnOriginalNames: Object.freeze([
      ...locationColumns.addressColumnOriginalNames,
    ]),
    outputColumnNames: Object.freeze({
      latitude: locationColumns.outputColumnNames.latitude,
      longitude: locationColumns.outputColumnNames.longitude,
      locationMatch: locationColumns.outputColumnNames.locationMatch,
    }),
  });
}

function _buildReadyEntry(
  options: Readonly<{
    datasetId: string;
    binding: DatasetGeocodingBinding.T;
    locationColumns: DatasetLocationColumns;
    addresses: readonly GeocodedAddress.T[];
  }>,
): DatasetLocationEntry {
  const { datasetId, binding, locationColumns, addresses } = options;
  const locationJoin: DuckDbLocationJoin = Object.freeze({
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(
      locationColumns.addressColumnOriginalNames,
    ),
    lookupCsvText: LocationLookup.buildCsvText(addresses),
    lookupRowCount: addresses.length,
    outputColumnNames: locationColumns.outputColumnNames,
  });
  const stamp = LocationLookup.buildStamp({
    binding,
    locationColumns,
    addresses,
  });
  return {
    datasetId,
    state: "ready",
    binding,
    locationColumns,
    locationJoin,
    stamp,
  };
}

async function _loadBoundDatasetLocation(
  options: Readonly<{
    datasetId: string;
    ticket: LocationReadScopeTicket;
    binding: DatasetGeocodingBinding.T;
    columns: readonly Readonly<DatasetColumn.T>[] | undefined;
  }>,
): Promise<DatasetLocationEntry> {
  const { datasetId, ticket, binding, columns } = options;
  const matchedColumns =
    columns === undefined
      ? undefined
      : getDatasetLocationColumns({ binding, columns });
  if (matchedColumns === undefined) {
    _logSkippedJoin({ datasetId, state: "broken" });
    return { datasetId, state: "broken", binding };
  }
  const locationColumns = _freezeLocationColumns(matchedColumns);
  LocationReadScope.assertCurrent(ticket);
  let addresses: readonly GeocodedAddress.T[];
  try {
    addresses = await CatalogReads.readFoundLocations(ticket, binding);
  } catch (error) {
    _rethrowIfAborted({ error, ticket });
    _logSkippedJoin({ datasetId, state: "unread-rows" });
    return {
      datasetId,
      state: "unread-rows",
      binding,
      locationColumns,
      stamp: UNREAD_LOCATIONS_STAMP,
    };
  }
  LocationReadScope.assertCurrent(ticket);
  return _buildReadyEntry({ datasetId, binding, locationColumns, addresses });
}

async function _loadSingleDatasetLocation(
  options: Readonly<{
    datasetId: string;
    ticket: LocationReadScopeTicket;
    columns: readonly Readonly<DatasetColumn.T>[] | undefined;
  }>,
): Promise<DatasetLocationEntry> {
  const { datasetId, ticket, columns } = options;
  let binding: DatasetGeocodingBinding.T | null;
  try {
    binding = await CatalogReads.readGeocodingBinding(ticket);
  } catch (error) {
    _rethrowIfAborted({ error, ticket });
    _logSkippedJoin({ datasetId, state: "unread-settings" });
    return { datasetId, state: "unread-settings" };
  }
  LocationReadScope.assertCurrent(ticket);
  if (binding === null) {
    return { datasetId, state: "unbound" };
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
    columns,
  });
}

function _freezeOptionalRecord<Value>(
  options: Readonly<{
    entries: readonly DatasetLocationEntry[];
    pick: (entry: DatasetLocationEntry) => Value | undefined;
  }>,
): Readonly<Record<string, Value>> {
  return Object.freeze(
    Object.fromEntries(
      options.entries.flatMap((entry) => {
        const selected = options.pick(entry);
        return selected === undefined
          ? []
          : [[entry.datasetId, selected] as const];
      }),
    ),
  );
}

function _buildCatalog(
  entries: readonly DatasetLocationEntry[],
): DatasetLocationsCatalog {
  return Object.freeze({
    bindingByDatasetId: _freezeOptionalRecord({
      entries,
      pick: (entry) => {
        return entry.binding;
      },
    }),
    locationColumnsByDatasetId: _freezeOptionalRecord({
      entries,
      pick: (entry) => {
        return entry.locationColumns;
      },
    }),
    locationJoinByDatasetId: _freezeOptionalRecord({
      entries,
      pick: (entry) => {
        return entry.locationJoin;
      },
    }),
    stampByDatasetId: _freezeOptionalRecord({
      entries,
      pick: (entry) => {
        return entry.stamp;
      },
    }),
    stateByDatasetId: Object.freeze(
      Object.fromEntries(
        entries.map((entry) => {
          return [entry.datasetId, entry.state] as const;
        }),
      ),
    ),
  });
}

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
    columns: readonly Readonly<DatasetColumn.T>[] | undefined;
  }>,
): Promise<DatasetLocationsCatalog> {
  const ticketEntries = _validateTicketEntries(options.tickets);
  if (ticketEntries.length === 0) {
    return NO_DATASET_LOCATIONS;
  }
  const entries = await Promise.all(
    ticketEntries.map(([datasetId, ticket]) => {
      return _loadSingleDatasetLocation({
        datasetId,
        ticket,
        columns: options.columns,
      });
    }),
  );
  ticketEntries.forEach(([, ticket]) => {
    LocationReadScope.assertCurrent(ticket);
  });
  return _buildCatalog(entries);
}
