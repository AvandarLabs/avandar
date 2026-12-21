import { MapTopBar } from "@/views/GisApp/shell/MapTopBar/MapTopBar";
import { useConfirmLeavingFailedMapSave } from "@/views/GisApp/useConfirmLeavingFailedMapSave/useConfirmLeavingFailedMapSave";
import { useGisAppTopBarActions } from "@/views/GisApp/useGisAppTopBarActions";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = { app: GisAppState; onOpenExport: () => void };

/**
 * Reloads the page to load the latest saved map. The editor's unload warning
 * still asks first, because the reload drops the change on screen.
 */
function _reloadMap(): void {
  window.location.reload();
}

/** Renders title, save, basemap, and bookmark controls for the current map. */
export function GisAppTopBar({ app, onOpenExport }: Props): ReactNode {
  const actions = useGisAppTopBarActions(app);
  useConfirmLeavingFailedMapSave(app.saveState);

  return (
    <MapTopBar
      avaMapId={app.avaMap.id}
      name={app.name}
      saveState={app.saveState}
      saveFailureReason={app.saveFailureReason}
      onRetrySave={app.saveNow}
      onReloadMap={_reloadMap}
      basemap={app.mapConfig.basemap}
      bookmarks={app.mapConfig.bookmarks}
      onNameChange={app.updateName}
      onOpenExport={onOpenExport}
      {...actions}
    />
  );
}
