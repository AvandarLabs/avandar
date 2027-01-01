import { createContext } from "react";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapViewerPopup } from "./getMapViewerPopupFromClick/getMapViewerPopupFromClick";

/** Local reader choices that can outlive a canvas during an access check. */
export type ReaderMapInteraction = {
  view?: AvaMapConfig.ViewState;
  popup?: MapViewerPopup;
  legend?: { isShort: boolean; isCollapsed: boolean };
};

/**
 * ReaderMapViewerAccess keeps the camera, popup and legend in memory while
 * access is rechecked. useLiveMapViewerState, MapViewerFrame and
 * MapViewerLegend use local state outside a data page reader.
 */
export const ReaderMapInteractionContext = createContext<
  | {
      interaction: ReaderMapInteraction;
      update: (changes: ReaderMapInteraction) => void;
    }
  | undefined
>(undefined);
