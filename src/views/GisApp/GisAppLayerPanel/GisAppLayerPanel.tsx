import { useUnmatchedJoinReport } from "@/views/GisApp/panels/LayerPanel/useUnmatchedJoinReport";
import { GisAppLayerList } from "./GisAppLayerList";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { GisAppLayerActions } from "@/views/GisApp/useGisAppLayerActions";
import type { ReactNode } from "react";

type Props = { app: GisAppState; actions: GisAppLayerActions };

/**
 * The layer list, with the open layer's controls underneath it. The list
 * stays on screen while a layer is being edited.
 */
export function GisAppLayerPanel({ app, actions }: Readonly<Props>): ReactNode {
  const selectedViewState = app.selectedLayerId
    ? app.layerViewStates.get(app.selectedLayerId)
    : undefined;
  useUnmatchedJoinReport({
    layer: app.selectedLayer,
    viewState: selectedViewState,
    onOpenMatchReport: () => {
      app.onInspectorViewChange({ type: "matchReport" });
    },
  });
  return <GisAppLayerList app={app} actions={actions} />;
}
