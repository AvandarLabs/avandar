import { useLingui } from "@lingui/react/macro";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { CreateMapButton } from "@/views/GisApp/MapListView/CreateMapButton/CreateMapButton";
import { EmptyMapList } from "@/views/GisApp/MapListView/EmptyMapList";
import { MapGrid } from "@/views/GisApp/MapListView/MapGrid";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ReactNode } from "react";

type Props = {
  avaMaps: readonly AvaMap.T[];
  workspaceSlug: string;
  datasetId?: string;
};

/** Lists workspace-visible maps and creates new maps for the workspace. */
export function MapListView({
  avaMaps,
  workspaceSlug,
  datasetId,
}: Props): ReactNode {
  const { t } = useLingui();
  const canManageMaps = useHasPermission("gis__can_manage_maps");

  return (
    <AppSlate
      title={t`Maps`}
      toolbarButtonSection={
        canManageMaps ? (
          <CreateMapButton
            workspaceSlug={workspaceSlug}
            datasetId={datasetId}
          />
        ) : null
      }
      containerProps={{ p: "md" }}
    >
      {avaMaps.length === 0 ? (
        <EmptyMapList />
      ) : (
        <MapGrid avaMaps={avaMaps} workspaceSlug={workspaceSlug} />
      )}
    </AppSlate>
  );
}
