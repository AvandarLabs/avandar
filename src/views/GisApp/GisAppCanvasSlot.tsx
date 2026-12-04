import { GisAppAnnotationTextOverlay } from "@/views/GisApp/GisAppAnnotationTextOverlay";
import { MapCanvasSurface } from "@/views/GisApp/MapCanvas/MapCanvasSurface/MapCanvasSurface";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = { app: GisAppState };

/** MapLibre canvas paired with the inline annotation text overlay. */
export function GisAppCanvasSlot({ app }: Readonly<Props>): ReactNode {
  return (
    <>
      <MapCanvasSurface containerRef={app.containerRef} />
      <GisAppAnnotationTextOverlay app={app} />
    </>
  );
}
