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
 * Keeps DataFrame and MapGadgetWidget on the same access decision and map
 * configuration when displaying a live map to a reader.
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
