import { propEq } from "@avandar/utils";
import { GisAppExportSurfaces } from "@/views/GisApp/GisAppExportSurfaces";
import { GisAppFeatureListDrawer } from "@/views/GisApp/GisAppFeatureListDrawer";
import { FeatureInspector } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode, RefObject } from "react";

type Props = {
  app: GisAppState;
  canvasRef: RefObject<HTMLDivElement | null>;
  isFeatureListOpen: boolean;
  isExportOpen: boolean;
  setIsExportOpen: (isOpen: boolean) => void;
  placeActions: PlaceToolController["featureActions"];
};

/**
 * The selected layer as the map draws it. For a dataset with location
 * settings that copy's popup also shows `location_match`, which the saved
 * layer never holds, so the drawer lists what the published popup will.
 */
function _getDrawnSelectedLayer(app: GisAppState): MapLayer.T | undefined {
  const { selectedLayer } = app;
  return selectedLayer
    ? (app.locatedMapConfig.layers.find(propEq("id", selectedLayer.id)) ??
        selectedLayer)
    : undefined;
}

/** Feature list drawer, inspector, and export modals mounted in the shell. */
export function GisAppFeatureDrawer(props: Readonly<Props>): ReactNode {
  const { app, canvasRef, isFeatureListOpen, placeActions } = props;
  return (
    <>
      {/* A feature opened over a list takes the list's slot rather than
          stacking under it, and offers the way back. */}
      {app.isInspectorOpen ? null : (
        <GisAppFeatureListDrawer app={app} canvasRef={canvasRef} />
      )}
      <FeatureInspector
        opened={app.isInspectorOpen}
        onClose={app.closeInspector}
        feature={app.selectedFeature}
        cluster={app.selectedCluster}
        layer={_getDrawnSelectedLayer(app)}
        categoryValueNames={app.categoryValueNames}
        canvasRef={canvasRef}
        mapRef={app.mapInstance.mapRef}
        onRowClick={app.onRowClick}
        onBackToTable={app.onBackToTable}
        onBackToList={isFeatureListOpen ? app.closeInspector : undefined}
        placeActions={placeActions}
      />
      <GisAppExportSurfaces
        app={app}
        isExportOpen={props.isExportOpen}
        setIsExportOpen={props.setIsExportOpen}
      />
    </>
  );
}
