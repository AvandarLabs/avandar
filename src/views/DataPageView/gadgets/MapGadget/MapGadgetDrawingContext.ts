import { createContext } from "react";
import type { ReaderLiveMapViewerResult } from "@/views/GisApp/MapViewer/MapViewer.types";

type DrawMap = Extract<ReaderLiveMapViewerResult, { kind: "ready" }>["draw"];

/**
 * Shares the drawing from ReaderMapAccess with MapGadgetWidget so the
 * canvas and surrounding frame use the same map configuration.
 */
export const MapGadgetDrawingContext = createContext<DrawMap | undefined>(
  undefined,
);
