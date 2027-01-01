import { isNonNullish, prop, promiseMap } from "@avandar/utils";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { assertLocationSnapshotsCurrent } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import {
  getSourceDatasetIdsFromLayers,
  makeLocatedDatasetsFromBindings,
} from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GeocodingBindingReadWithProof } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";

/** One dataset's settings with the access and proof they were read under. */
type VerifiedSource = GeocodingBindingReadWithProof &
  Readonly<{ ticket: LocationReadScopeTicket }>;

/** The located datasets of some layers, and a check that they still hold. */
export type LocatedDatasetsRead = {
  locatedDatasets: LocatedDatasets;

  /** The settings of each located dataset, as they were verified. */
  bindings: DatasetGeocodingBinding.T[];

  /**
   * Throws once access to any of the datasets is retired, or its location
   * settings may have changed, including a dataset that had none. Call it
   * just before using the result for something that cannot be undone, for
   * example an upload.
   */
  assertSourcesCurrent: () => void;
};

async function _readVerifiedSource(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: Dataset.Id }>,
): Promise<VerifiedSource> {
  const ticket = await LocationReadScope.authorizeDatasetRead(options);
  const { binding, proof } =
    await CatalogReads.readGeocodingBindingWithProof(ticket);
  return { ticket, binding, proof };
}

function _assertSourcesCurrent(sources: readonly VerifiedSource[]): void {
  sources.forEach(({ ticket }) => {
    LocationReadScope.assertCurrent(ticket);
  });
  assertLocationSnapshotsCurrent(
    Object.fromEntries(
      sources.map(({ ticket, proof }) => {
        return [ticket.datasetId, { bindingProof: proof }];
      }),
    ),
  );
}

/**
 * Reads which of the layers' datasets have location settings, as the
 * signed-in user acting in `workspaceId`. Rejects when any dataset may not be
 * read, or when access or settings change before the last one is read, so a
 * caller never acts on a partial answer.
 *
 * Use it outside React, for example to capture a map's inputs before
 * publishing it. In React, use `useLocatedDatasets`.
 */
export async function getLocatedDatasetsFromLayers(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    workspaceId: Workspace.Id;
  }>,
): Promise<LocatedDatasetsRead> {
  const { layers, workspaceId } = options;
  const sources = await promiseMap(
    getSourceDatasetIdsFromLayers(layers),
    (datasetId) => {
      return _readVerifiedSource({ workspaceId, datasetId });
    },
  );
  const assertSourcesCurrent = (): void => {
    _assertSourcesCurrent(sources);
  };
  assertSourcesCurrent();
  const bindings = sources.map(prop("binding")).filter(isNonNullish);
  return {
    bindings,
    locatedDatasets: makeLocatedDatasetsFromBindings(bindings),
    assertSourcesCurrent,
  };
}
