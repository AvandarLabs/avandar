import { useLingui } from "@lingui/react/macro";
import { Modal } from "@mantine/core";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { AddMapToDashboardModal } from "@/views/GisApp/export/AddMapToDashboardModal/AddMapToDashboardModal";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ReactNode } from "react";

type Props = {
  mapId: AvaMap.Id;
  opened: boolean;
  onClose: () => void;
};

/** The modal that adds this map to one of the user's dashboards. */
export function GisAppAddToDashboardModal({
  mapId,
  opened,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      title={t`Add to dashboard`}
    >
      <AddMapToDashboardModal
        mapId={mapId}
        workspaceSlug={workspace.slug}
        onClose={onClose}
      />
    </Modal>
  );
}
