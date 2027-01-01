import { GisAppExportSurfaces } from "@/views/GisApp/GisAppExportSurfaces";
import { GisAppFeatureListDrawer } from "@/views/GisApp/GisAppFeatureListDrawer";
import { FeatureInspector } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector";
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
        pointResults={app.pointResults}
        // Grouped rows keep their own owner, whatever the sidebar selects.
        layer={app.pointResults ? app.pointDetailLayer : app.selectedLayer}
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
