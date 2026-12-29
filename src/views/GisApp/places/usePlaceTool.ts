import { where } from "@avandar/utils";
import { useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualPlacesStore as PlacesStore } from "@/clients/places/VirtualPlacesStore/VirtualPlacesStore";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { createAddressPreview } from "@/views/GisApp/places/createAddressPreview/createAddressPreview";
import { getAddressSearchBiasFromGisAppState } from "@/views/GisApp/places/getAddressSearchBiasFromGisAppState/getAddressSearchBiasFromGisAppState";
import { getPlacesLayerDatasetIds } from "@/views/GisApp/places/getPlacesLayerDatasetIds/getPlacesLayerDatasetIds";
import { useKnownPlacesDatasetIds } from "@/views/GisApp/places/useKnownPlacesDatasetIds";
import { usePlacesActions } from "@/views/GisApp/places/usePlacesActions";
import { useRefreshPlacesOnMapOpen } from "@/views/GisApp/places/useRefreshPlacesOnMapOpen";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";

function _toDatasetOptions({
  datasets,
  placesDatasetIds,
}: Readonly<{
  datasets: readonly Dataset.T[];
  placesDatasetIds: ReadonlySet<Dataset.Id>;
}>): Array<{ value: Dataset.Id; label: string }> {
  return datasets
    .filter((dataset) => {
      return placesDatasetIds.has(dataset.id);
    })
    .map((dataset) => {
      return { value: dataset.id, label: dataset.name };
    });
}

function _createLocationActions(
  app: GisAppState,
): Pick<PlaceToolController, "getBiasBox" | "previewAddress" | "armMapPick"> {
  return {
    getBiasBox: () => {
      return getAddressSearchBiasFromGisAppState(app);
    },
    previewAddress: (candidate, ordinal, options) => {
      return createAddressPreview(
        app.mapInstance.mapRef.current,
        candidate,
        ordinal,
        {
          ...options,
          chromeInsetsRef: app.insetsRef,
          subscribeToChromeInsets: app.subscribeToInsets,
        },
      );
    },
    armMapPick: () => {
      app.setMapToolMode({ type: "place" });
    },
  };
}

/**
 * Builds the "Add a place" tool's controller from the GIS app state: which
 * places datasets exist and which one this map saves to, plus every write.
 * Called once by `GisAppMapShell`, which hands it to the tool cluster and the
 * feature inspector.
 */
export function usePlaceTool(app: GisAppState): PlaceToolController {
  const workspaceId = app.avaMap.workspaceId;
  const user = useCurrentUser();
  const placesDatasetIds = useKnownPlacesDatasetIds(
    PlacesStore.usePlacesDatasetIds(workspaceId),
  );
  const [datasets = []] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const [datasetColumns = []] = DatasetColumnClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const placesLayerDatasetIds = useMemo(() => {
    return getPlacesLayerDatasetIds({
      layers: app.mapConfig.layers,
      placesDatasetIds,
    });
  }, [app.mapConfig.layers, placesDatasetIds]);
  const actions = usePlacesActions({
    app,
    datasets,
    datasetColumns,
    placesDatasetIds,
    targetDatasetId: placesLayerDatasetIds[0],
  });
  useRefreshPlacesOnMapOpen({
    placesLayerDatasetIds,
    userId: user?.id as User.Id | undefined,
    workspaceId,
  });
  return {
    ...actions,
    state: app.placeToolState,
    isArmed: app.mapToolMode.type === "place",
    targetDatasetId: placesLayerDatasetIds[0],
    placesDatasetOptions: _toDatasetOptions({ datasets, placesDatasetIds }),
    searchScopeKey: JSON.stringify([user?.id, workspaceId, app.avaMap.id]),
    ..._createLocationActions(app),
  };
}
