import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { useLocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/useLocatedDatasets";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = { layer: MapLayer.T; onLayerChange: LayerChangeHandler };

/**
 * Turns fanning out points that share one location on or off. Until the
 * author chooses, it shows the default: on for a dataset with verified
 * location settings, off otherwise.
 */
export function SpreadStackedPointsSwitch({
  layer,
  onLayerChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const locatedDatasets = useLocatedDatasets({
    layers: [layer],
    workspaceId: workspace.id,
  });
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer);
  const isDatasetLocated =
    datasetId !== undefined && locatedDatasets.has(datasetId);
  return (
    <Switch
      label={t`Spread points that share a location`}
      description={t`Points at the same location fan out around it on the map. Their saved locations do not change.`}
      checked={MapLayer.getSpreadsStackedPoints({ layer, isDatasetLocated })}
      onChange={(event) => {
        const spreadsStackedPoints = event.currentTarget.checked;
        onLayerChange((current) => {
          return MapLayerUpdates.withSpreadsStackedPoints({
            layer: current,
            spreadsStackedPoints,
          });
        });
      }}
    />
  );
}
