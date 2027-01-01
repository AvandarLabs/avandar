import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

/** Which camera a read-only map opens on: its saved view or a bookmark. */
export type MapViewerCamera =
  | { type: "saved" }
  | { type: "bookmark"; bookmarkId: AvaMapConfig.BookmarkId };

/**
 * Where a read-only map's features come from: the live map and its datasets,
 * or the snapshot a public data page published.
 */
export type MapViewerSource =
  | { type: "live"; mapId: AvaMap.Id; workspaceId: Workspace.Id }
  | {
      type: "snapshot";
      mapId: AvaMap.Id;
      dataPageId: DataPage.Id;
      snapshotRevision: string;
    };

/** How a read-only map is framed on the page. */
export type MapViewerDisplay = {
  camera: MapViewerCamera;
  heightPx: number;
  showLegend: boolean;
  isInteractive: boolean;
};

/** The live map's access decision and the drawing it authorizes. */
export type ReaderLiveMapViewerResult =
  | { kind: "loading" | "noAccess" }
  | { kind: "failed"; retry: () => void }
  | { kind: "ready"; draw: (display: MapViewerDisplay) => ReactNode };
