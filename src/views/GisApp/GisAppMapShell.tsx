import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { GisAppCanvasSlot } from "@/views/GisApp/GisAppCanvasSlot";
import { GisAppFeatureDrawer } from "@/views/GisApp/GisAppFeatureDrawer";
import { GisAppFirstRunCard } from "@/views/GisApp/GisAppFirstRunCard";
import { GisAppFurnitureBar } from "@/views/GisApp/GisAppFurnitureBar";
import { GisAppLayerPanel } from "@/views/GisApp/GisAppLayerPanel/GisAppLayerPanel";
import { GisAppMapLegend } from "@/views/GisApp/GisAppMapLegend";
import { GisAppMapToolCluster } from "@/views/GisApp/GisAppMapToolCluster";
import { GisAppStatusCard } from "@/views/GisApp/GisAppStatusCard";
import { GisAppTimeSlider } from "@/views/GisApp/GisAppTimeSlider";
import { GisAppTopBar } from "@/views/GisApp/GisAppTopBar";
import { usePlaceTool } from "@/views/GisApp/places/usePlaceTool";
import { MapShell } from "@/views/GisApp/shell/MapShell/MapShell";
import { useGisAppLayerActions } from "@/views/GisApp/useGisAppLayerActions";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";

type Props = { app: GisAppState };

type GisAppMapShellState = {
  layerActions: ReturnType<typeof useGisAppLayerActions>;
  placeTool: ReturnType<typeof usePlaceTool>;
  mapSurfaceRef: RefObject<HTMLDivElement | null>;
  isExportOpen: boolean;
  setIsExportOpen: Dispatch<SetStateAction<boolean>>;
  isFeatureListOpen: boolean;
  onOpenExport: () => void;
};

function useGisAppMapShellState(app: GisAppState): GisAppMapShellState {
  const layerActions = useGisAppLayerActions(app);
  const placeTool = usePlaceTool(app);
  const mapSurfaceRef = useRef<HTMLDivElement>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  // The open list takes over the bottom-center stack (status and time
  // slider) so the drawer and the floating chrome never overlap.
  const isFeatureListOpen = app.mapConfig.layers.some((layer) => {
    return layer.id === app.featureListLayerId;
  });
  return {
    layerActions,
    placeTool,
    mapSurfaceRef,
    isExportOpen,
    setIsExportOpen,
    isFeatureListOpen,
    onOpenExport: (): void => {
      setIsExportOpen(true);
    },
  };
}

/** Composes the application shell from independently focused GIS surfaces. */
export function GisAppMapShell({ app }: Props): ReactNode {
  const { t } = useLingui();
  const shell = useGisAppMapShellState(app);
  const { isFeatureListOpen } = shell;
  const timeSlider = isFeatureListOpen ? undefined : (
    <GisAppTimeSlider app={app} />
  );

  return (
    <MapShell
      mapLabel={t`Map of ${app.name}`}
      isChromeHidden={app.isChromeHidden}
      topBarRef={app.topBarRef}
      leftColumnRef={app.leftColumnRef}
      rightColumnRef={app.rightColumnRef}
      canvasSurfaceRef={shell.mapSurfaceRef}
      canvas={<GisAppCanvasSlot app={app} />}
      topBar={<GisAppTopBar app={app} onOpenExport={shell.onOpenExport} />}
      layerPanel={<GisAppLayerPanel app={app} actions={shell.layerActions} />}
      legend={<GisAppMapLegend app={app} />}
      statusCard={isFeatureListOpen ? null : <GisAppStatusCard app={app} />}
      timeSlider={timeSlider}
      toolCluster={
        <GisAppMapToolCluster app={app} placeTool={shell.placeTool} />
      }
      firstRunCard={
        <GisAppFirstRunCard
          app={app}
          onAddLayerFromSource={shell.layerActions.onAddLayerFromSource}
        />
      }
      furnitureBar={<GisAppFurnitureBar app={app} />}
      featureDrawer={
        <GisAppFeatureDrawer
          app={app}
          canvasRef={shell.mapSurfaceRef}
          isFeatureListOpen={shell.isFeatureListOpen}
          isExportOpen={shell.isExportOpen}
          setIsExportOpen={shell.setIsExportOpen}
          placeActions={shell.placeTool.featureActions}
        />
      }
    />
  );
}
