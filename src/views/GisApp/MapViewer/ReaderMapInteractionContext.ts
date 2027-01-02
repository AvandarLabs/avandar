import { createContext } from "react";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapViewerPopup } from "./getMapViewerPopupFromClick/getMapViewerPopupFromClick";

/** Camera, popup and legend choices for the reader's map. */
export type ReaderMapInteraction = {
  view?: AvaMapConfig.ViewState;
  popup?: MapViewerPopup;
  legend?: { isShort: boolean; isCollapsed: boolean };
};

/**
 * Shares ReaderMapViewerAccess's interaction state with
 * useLiveMapViewerState, MapViewerFrame and MapViewerLegend.
 */
export const ReaderMapInteractionContext = createContext<
  | {
      interaction: ReaderMapInteraction;
      update: (changes: ReaderMapInteraction) => void;
    }
  | undefined
>(undefined);
