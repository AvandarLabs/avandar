import { prop, propEq } from "@avandar/utils";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { captureDependencyTickets } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { getCatalogLocationSource } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { ReadCurrentLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";

type ReaderOptions = Readonly<{
  attempt: QueryAttempt;
  /** The location answers the query already read for its own datasets. */
  locations: DatasetLocationsCatalog;
  runnerOptions: QetlRunnerOptions;
}>;

/**
 * Authorizes and reads datasets the query does not name itself. Their tickets
 * and answers join the attempt, so a later change makes it obsolete.
 */
async function _readUnnamedSources(
  options: ReaderOptions &
    Readonly<{ sources: readonly VirtualLocationSource[] }>,
): Promise<DatasetLocationsCatalog> {
  const { attempt, runnerOptions, sources } = options;
  const datasetIds = sources.map(prop("datasetId")) as Dataset.Id[];
  if (datasetIds.length === 0) {
    return NO_DATASET_LOCATIONS;
  }
  try {
    await runnerOptions.assertQueryDependencies?.(datasetIds);
  } catch (error: unknown) {
    // A dataset no longer available leaves the copy unverifiable, so a miss.
    // The current SQL is then authorized on what it names now.
    if (error instanceof WorkspaceRelationsDeniedError) {
      return NO_DATASET_LOCATIONS;
    }
    throw error;
  }
  const tickets = captureDependencyTickets({
    workspaceAuthorization: runnerOptions.workspaceAuthorization,
    datasetColumnSource: runnerOptions.datasetColumnSource,
    queryDependencies: datasetIds,
  });
  if (tickets === undefined) {
    return NO_DATASET_LOCATIONS;
  }
  attempt.nestedReads.push({ ticketsByDatasetId: tickets });
  // Only settings are compared for a dataset that had none, and those need no
  // columns to read.
  const columns = sources.some(propEq("state", "ready"))
    ? await CatalogReads.readDatasetColumns(datasetIds)
    : undefined;
  const locations = await loadDatasetLocations({ tickets, columns });
  attempt.nestedReads.push({
    snapshotProofsByDatasetId: locations.snapshotProofsByDatasetId,
  });
  return locations;
}

/**
 * Creates the reader a cache probe compares a virtual dataset's saved sources
 * with. It needs only their ids, so a warm copy is checked without planning
 * its SQL or the concepts it names.
 */
export function createCurrentLocationSourceReader(
  options: ReaderOptions,
): ReadCurrentLocationSources {
  return async (sources) => {
    const namedStates = options.locations.stateByDatasetId;
    const unnamedLocations = await _readUnnamedSources({
      ...options,
      sources: sources.filter((source) => {
        return namedStates[source.datasetId] === undefined;
      }),
    });
    return new Map(
      sources.flatMap(({ datasetId }) => {
        const locations =
          namedStates[datasetId] === undefined
            ? unnamedLocations
            : options.locations;
        const current = getCatalogLocationSource({
          datasetId,
          joinState:
            locations.locationJoinByDatasetId[datasetId] === undefined
              ? "unjoined"
              : "joined",
          locations,
        });
        return current === undefined ? [] : [[datasetId, current] as const];
      }),
    );
  };
}
