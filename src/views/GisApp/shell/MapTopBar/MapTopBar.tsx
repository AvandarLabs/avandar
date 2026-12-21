import { MapOutputActions } from "@/views/GisApp/shell/MapTopBar/MapOutputActions/MapOutputActions";
import { MapTitleInput } from "@/views/GisApp/shell/MapTopBar/MapTitleInput/MapTitleInput";
import css from "@/views/GisApp/shell/MapTopBar/MapTopBar.module.css";
import { SaveStateIndicator } from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type {
  MapSaveFailureReason,
  MapSaveState,
} from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ReactNode } from "react";

type Props = {
  avaMapId: AvaMap.Id;
  name: string;
  saveState: MapSaveState;
  saveFailureReason: MapSaveFailureReason | undefined;
  onRetrySave: () => void;
  onReloadMap: () => void;
  basemap: AvaMapConfig.Basemap;
  bookmarks: readonly AvaMapConfig.Bookmark[];
  onNameChange: (name: string) => void;
  onBasemapChange: (basemap: AvaMapConfig.Basemap) => void;
  onSaveCurrentView: () => void;
  onGoToBookmark: (bookmark: AvaMapConfig.Bookmark) => void;
  onRemoveBookmark: (bookmarkId: AvaMapConfig.BookmarkId) => void;
  onOpenExport: () => void;
};

/** Renders map identity on the left and map output actions on the right. */
export function MapTopBar({
  avaMapId,
  name,
  saveState,
  saveFailureReason,
  onRetrySave,
  onReloadMap,
  basemap,
  bookmarks,
  onNameChange,
  onBasemapChange,
  onSaveCurrentView,
  onGoToBookmark,
  onRemoveBookmark,
  onOpenExport,
}: Props): ReactNode {
  return (
    <>
      <div className={css.mapTopBarCluster}>
        <MapTitleInput name={name} onNameChange={onNameChange} />
        <SaveStateIndicator
          saveState={saveState}
          failureReason={saveFailureReason}
          onRetrySave={onRetrySave}
          onReloadMap={onReloadMap}
        />
      </div>
      <div className={css.mapTopBarCluster}>
        <MapOutputActions
          {...{
            avaMapId,
            name,
            basemap,
            bookmarks,
            onBasemapChange,
            onSaveCurrentView,
            onGoToBookmark,
            onRemoveBookmark,
            onOpenExport,
          }}
        />
      </div>
    </>
  );
}
