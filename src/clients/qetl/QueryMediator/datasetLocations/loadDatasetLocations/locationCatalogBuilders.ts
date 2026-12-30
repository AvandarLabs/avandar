/**
 * Ticket validation, frozen column/entry builders, and catalog assembly
 * helpers backing `loadDatasetLocations`.
 */

import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationLookup } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type { LocationLoadTicketEntry } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/locationLoadAbortGuard";

/**
 * Per-dataset status of location catalog resolution for one workspace query.
 */
export type DatasetLocationState =
  | "unbound"
  | "unread-settings"
  | "broken"
  | "unread-rows"
  | "ready";

/** Consumption proofs recorded for one dataset's location catalog reads. */
export type DatasetLocationSnapshotProofs = Readonly<{
  bindingProof?: LocationSnapshotConsumptionProof;
  foundProof?: LocationSnapshotConsumptionProof;
}>;

/**
 * Coherent per-dataset location settings, validated column names, DuckDB join
 * specifications, projection stamps, and safe condition states for one
 * workspace query.
 */
export type DatasetLocationsCatalog = Readonly<{
  bindingByDatasetId: Readonly<Record<string, DatasetGeocodingBinding.T>>;
  locationColumnsByDatasetId: Readonly<Record<string, DatasetLocationColumns>>;
  locationJoinByDatasetId: Readonly<Record<string, DuckDbLocationJoin>>;
  stampByDatasetId: Readonly<Record<string, string>>;
  stateByDatasetId: Readonly<Record<string, DatasetLocationState>>;
  snapshotProofsByDatasetId?: Readonly<
    Record<string, DatasetLocationSnapshotProofs>
  >;
}>;

/** Per-dataset intermediate resolution entry before catalog assembly. */
export type DatasetLocationEntry = Readonly<{
  datasetId: string;
  state: DatasetLocationState;
  binding?: DatasetGeocodingBinding.T;
  locationColumns?: DatasetLocationColumns;
  locationJoin?: DuckDbLocationJoin;
  stamp?: string;
  snapshotProofs?: DatasetLocationSnapshotProofs;
}>;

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

/** Validates that every ticket is current and shares one workspace scope. */
export function validateLocationLoadTickets(
  tickets: Readonly<Record<string, LocationReadScopeTicket>>,
): readonly LocationLoadTicketEntry[] {
  const entries = Object.entries(tickets);
  let expectedUserId: string | undefined;
  let expectedWorkspaceId: string | undefined;
  let expectedPlatform: string | undefined;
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
      expectedPlatform = ticket.platform;
      return;
    }
    if (ticket.userId !== expectedUserId) {
      throw new LocationReadScopeError("owner-mismatch");
    }
    if (ticket.workspaceId !== expectedWorkspaceId) {
      throw new LocationReadScopeError("workspace-epoch-mismatch");
    }
    if (ticket.platform !== expectedPlatform) {
      throw new LocationReadScopeError("platform-mismatch");
    }
  });
  return entries;
}

/** Deep-freezes validated input and output column names for a location join. */
export function freezeLocationColumns(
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

type BuildReadyLocationEntryOptions = Readonly<{
  datasetId: string;
  binding: DatasetGeocodingBinding.T;
  locationColumns: DatasetLocationColumns;
  addresses: readonly GeocodedAddress.T[];
  snapshotProofs: DatasetLocationSnapshotProofs;
}>;

/** Builds a frozen `"ready"` location entry with join SQL and stamp. */
export function buildReadyLocationEntry(
  options: BuildReadyLocationEntryOptions,
): DatasetLocationEntry {
  const { datasetId, binding, locationColumns, addresses, snapshotProofs } =
    options;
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
    snapshotProofs,
  };
}

/** Assembles a frozen `DatasetLocationsCatalog` from per-dataset entries. */
export function buildDatasetLocationsCatalog(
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
    snapshotProofsByDatasetId: _freezeOptionalRecord({
      entries,
      pick: (entry) => {
        return entry.snapshotProofs;
      },
    }),
  });
}
