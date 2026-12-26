import { OpenDatasetModal } from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal";
import type { DataExplorerSession } from "@/views/DataExplorerApp/useDataExplorerSession";
import type { ReactNode } from "react";

type Props = {
  /** The session the picked dataset is opened in. */
  session: Pick<DataExplorerSession, "onOpenDataset">;
  opened: boolean;
  onClose: () => void;
};

/**
 * The Data Explorer's "open dataset" modal: opens the picked dataset in the
 * session, then closes. `DataExplorerApp` renders it.
 */
export function ExplorerOpenDatasetModal({
  session,
  opened,
  onClose,
}: Props): ReactNode {
  return (
    <OpenDatasetModal
      opened={opened}
      onClose={onClose}
      onOpen={(info, rawSql) => {
        session.onOpenDataset(info, rawSql);
        onClose();
      }}
    />
  );
}
