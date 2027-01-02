import { MapViewer } from "@/views/GisApp/MapViewer/MapViewer";
import { ReaderLiveMapViewer } from "@/views/GisApp/MapViewer/ReaderLiveMapViewer";
import { MapGadgetDrawingContext } from "./MapGadgetDrawingContext";
import type { GadgetDataSource } from "../GadgetDataSource.types";
import type { ReaderLiveMapViewerResult } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type Props = {
  data: GadgetDataSource;
  mapId: string;
  renderFrame: (
    access: ReaderLiveMapViewerResult["kind"],
    retry?: () => void,
  ) => ReactNode;
};

/**
 * Supplies the same map configuration to DataFrame and MapGadgetWidget.
 * A reader's map is drawn only after every dataset in it has been checked.
 */
export function ReaderMapAccess({
  data,
  mapId,
  renderFrame,
}: Readonly<Props>): ReactNode {
  const source = data.getMapSource(mapId);
  const render = (result: ReaderLiveMapViewerResult): ReactNode => {
    return (
      <MapGadgetDrawingContext.Provider
        value={result.kind === "ready" ? result.draw : undefined}
      >
        {renderFrame(
          result.kind,
          result.kind === "failed" ? result.retry : undefined,
        )}
      </MapGadgetDrawingContext.Provider>
    );
  };
  if (source?.type !== "live") {
    return render({
      kind: "ready",
      draw: (display) => {
        return source ? <MapViewer source={source} display={display} /> : null;
      },
    });
  }
  return <ReaderLiveMapViewer source={source} render={render} />;
}
