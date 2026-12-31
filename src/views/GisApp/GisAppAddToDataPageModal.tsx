import { useLingui } from "@lingui/react/macro";
import { Modal } from "@mantine/core";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { AddMapToDataPageModal } from "@/views/GisApp/export/AddMapToDataPageModal/AddMapToDataPageModal";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ReactNode } from "react";

type Props = {
  mapId: AvaMap.Id;
  opened: boolean;
  onClose: () => void;
};

/** The modal that adds this map to one of the user's data pages. */
export function GisAppAddToDataPageModal({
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
      <AddMapToDataPageModal
        mapId={mapId}
        workspaceSlug={workspace.slug}
        onClose={onClose}
      />
    </Modal>
  );
}
