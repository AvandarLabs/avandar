import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import {
  getSourceDatasetIdsFromLayers,
  makeLocatedDatasetsFromBindings,
} from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";

/**
 * Names one sign-in, so the same user signing in again is a new owner.
 * `undefined` while nobody is known to be signed in.
 */
function _getSignedInOwner(): string | undefined {
  const userId = LocationReadScope.getAuthenticatedUserId();
  return userId === undefined || LocationReadScope.isSignedOut()
    ? undefined
    : `${userId}:${LocationReadScope.getSignOutSequence()}`;
}

/** Whether the signed-in user's location settings may be read now. */
function useCanReadLocationSettings(): boolean {
  const owner = useSyncExternalStore(
    LocationReadScope.subscribe,
    _getSignedInOwner,
    _getSignedInOwner,
  );
  const [readingOwner, setReadingOwner] = useState(owner);
  // A new owner does not restart the reads that the last owner's exit
  // emptied. Reading nothing for one render unmounts them, so they start
  // over when they mount again.
  useEffect(() => {
    setReadingOwner(owner);
  }, [owner]);
  return owner !== undefined && owner === readingOwner;
}

/**
 * Renders the caller again as soon as the session, or access to the
 * workspace or one of the datasets, is retired.
 */
function useLocationScopeChanges(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetIds: readonly Dataset.Id[];
  }>,
): void {
  const getSnapshot = (): string => {
    return options.datasetIds
      .map((datasetId) => {
        return LocationReadScopeGuard.getToken({
          workspaceId: options.workspaceId,
          datasetId,
        });
      })
      .join("|");
  };
  useSyncExternalStore(LocationReadScope.subscribe, getSnapshot, getSnapshot);
}

/**
 * Which of the layers' datasets have location settings in `workspaceId`,
 * each mapped to its `location_match` column. A dataset counts only while an
 * authorized read of its settings is verified: settings that are missing,
 * loading, failed, or revoked leave it out.
 *
 * Use it on workspace surfaces that draw or show a layer's spread default,
 * for example with `withLocatedDatasetDefaults`. The map keeps its identity
 * until its entries change, so it can be a memo dependency.
 *
 * Public viewers must not call it. It reads the private catalog for any
 * signed-in user, including one who is looking at a public page. Draw those
 * from the choices stored in the published snapshot.
 */
export function useLocatedDatasets(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    workspaceId: Workspace.Id;
  }>,
): LocatedDatasets {
  const { layers, workspaceId } = options;
  const canRead = useCanReadLocationSettings();
  const datasetIds = canRead ? getSourceDatasetIdsFromLayers(layers) : [];
  useLocationScopeChanges({ workspaceId, datasetIds });
  const queries = datasetIds.map((datasetId) => {
    return CatalogReads.getGeocodingBindingQuery(datasetId);
  });
  const results = useQueries({ queries });
  const verifiedBindings = results.map((result, index) => {
    // An observer can hold settings whose proof has since been retired, so
    // the catalog checks them again on every render.
    return result.isError || result.data === undefined
      ? undefined
      : queries[index]?.select(result.data);
  });
  const locatedDatasets = makeLocatedDatasetsFromBindings(
    verifiedBindings.filter((binding) => {
      return binding?.workspaceId === workspaceId;
    }),
  );
  const entriesSignature = JSON.stringify(
    Array.from(locatedDatasets.entries()),
  );
  return useMemo(() => {
    return locatedDatasets;
    // The map is rebuilt on every render. Keep the first one until its
    // entries change, so callers can depend on its identity.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [entriesSignature]);
}
