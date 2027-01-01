/**
 * The location sources behind a virtual dataset's rows: how they are read from
 * a query's catalog, combined through nested virtual datasets, and compared
 * with the current catalog before a cached copy of the rows is served.
 */

import { getGeocodingBindingRevision } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { LocationJoinState } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";

/**
 * Reads what the given sources are now, by dataset id, leaving out any that
 * cannot be verified. Throws when one may no longer be read.
 */
export type ReadCurrentLocationSources = (
  sources: readonly VirtualLocationSource[],
) => Promise<ReadonlyMap<string, VirtualLocationSource>>;

/** What a cache probe needs to check a virtual dataset before serving it. */
export type VirtualHitCheck = Readonly<{
  readCurrent: ReadCurrentLocationSources;
  virtualDatasetIds: ReadonlySet<string>;
}>;

/** The sources behind a query's rows, and whether each one is verified. */
export type QueryLocationSources = Readonly<{
  isVerified: boolean;
  sources: readonly VirtualLocationSource[];
}>;

/** Whether both reads found the same location settings and matches. */
function _isSameLocationRead(
  options: Readonly<{
    first: VirtualLocationSource;
    second: VirtualLocationSource;
  }>,
): boolean {
  const { first, second } = options;
  if (first.state === "unbound" || second.state === "unbound") {
    return first.state === second.state;
  }
  return (
    first.bindingRevision === second.bindingRevision &&
    first.stamp === second.stamp
  );
}

function _isSavedSourceCurrent(
  options: Readonly<{
    current: VirtualLocationSource | undefined;
    saved: VirtualLocationSource;
  }>,
): boolean {
  const { current, saved } = options;
  if (
    current === undefined ||
    !_isSameLocationRead({ first: saved, second: current })
  ) {
    return false;
  }
  return (
    saved.state === "unbound" ||
    saved.joinState === "unjoined" ||
    (current.state === "ready" && current.joinState === "joined")
  );
}

/**
 * Decides whether a cached virtual dataset may be served: only when every
 * source it was read from is still what it was. Rows that do not name their
 * sources are always a miss.
 */
export async function validateVirtualLocationSources(
  options: Readonly<{
    sources: readonly VirtualLocationSource[] | "unverified" | undefined;
    readCurrent: ReadCurrentLocationSources;
  }>,
): Promise<"current" | "miss"> {
  const { sources, readCurrent } = options;
  if (sources === undefined || sources === "unverified") {
    return "miss";
  }
  if (sources.length === 0) {
    return "current";
  }
  const currentByDatasetId = await readCurrent(sources);
  return sources.every((saved) => {
    return _isSavedSourceCurrent({
      saved,
      current: currentByDatasetId.get(saved.datasetId),
    });
  })
    ? "current"
    : "miss";
}

/**
 * One dataset's location state as a query's catalog read it, or `undefined`
 * when its settings or matches could not be read or joined.
 */
export function getCatalogLocationSource(
  options: Readonly<{
    datasetId: string;
    joinState: LocationJoinState | undefined;
    locations: DatasetLocationsCatalog;
  }>,
): VirtualLocationSource | undefined {
  const { datasetId, joinState, locations } = options;
  const state = locations.stateByDatasetId[datasetId];
  if (state === "unbound") {
    return { datasetId, state };
  }
  const binding = locations.bindingByDatasetId[datasetId];
  const stamp = locations.stampByDatasetId[datasetId];
  if (
    state !== "ready" ||
    binding === undefined ||
    stamp === undefined ||
    joinState === undefined ||
    joinState === "missing-inputs"
  ) {
    return undefined;
  }
  return {
    datasetId,
    state,
    bindingRevision: getGeocodingBindingRevision(binding),
    stamp,
    joinState,
  };
}

/**
 * One entry per dataset, for reads made by the same query. Throws
 * `LocationSnapshotObsoleteError` when two of them found different settings or
 * matches, since the query would then mix rows from both.
 */
export function mergeLocationSources(
  sources: readonly VirtualLocationSource[],
): VirtualLocationSource[] {
  const merged = sources.reduce((sourceById, source) => {
    const prior = sourceById.get(source.datasetId);
    if (
      prior !== undefined &&
      !_isSameLocationRead({ first: prior, second: source })
    ) {
      throw new LocationSnapshotObsoleteError([source.datasetId as Dataset.Id]);
    }
    // One read may load fewer columns than another, and so skip the join.
    const isPriorWider =
      prior?.state === "ready" && prior.joinState === "joined";
    return isPriorWider
      ? sourceById
      : sourceById.set(source.datasetId, source);
  }, new Map<string, VirtualLocationSource>());
  return [...merged.values()];
}

/**
 * The sources behind the rows a query read from its loaded datasets: each
 * dataset's own location state, and the sources each virtual one was read from.
 */
export function collectLoadedLocationSources(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    locations: DatasetLocationsCatalog;
    virtualDatasetIds: ReadonlySet<string>;
  }>,
): QueryLocationSources {
  const reads = options.datasetIds.map((datasetId) => {
    const own = getCatalogLocationSource({
      datasetId,
      joinState: QueryableRelationColumns.getLocationJoinState(datasetId),
      locations: options.locations,
    });
    const nested =
      QueryableRelationColumns.getVirtualSources(datasetId) ??
      (options.virtualDatasetIds.has(datasetId) ? "unverified" : []);
    return {
      isVerified: own !== undefined && nested !== "unverified",
      sources: [
        ...(own === undefined ? [] : [own]),
        ...(nested === "unverified" ? [] : nested),
      ],
    };
  });
  return {
    isVerified: reads.every((read) => {
      return read.isVerified;
    }),
    sources: mergeLocationSources(
      reads.flatMap((read) => {
        return read.sources;
      }),
    ),
  };
}
