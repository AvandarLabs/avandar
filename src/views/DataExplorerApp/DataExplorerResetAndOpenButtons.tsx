import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconFolderOpen, IconRotateClockwise } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onReset: () => void;
  onOpenDatasetModal: () => void;
};

/** Reset and Open-dataset action buttons for the Data Explorer toolbar. */
export function DataExplorerResetAndOpenButtons({
  onReset,
  onOpenDatasetModal,
}: Props): ReactNode {
  return (
    <>
      <Button
        variant="subtle"
        color="neutral"
        leftSection={<IconRotateClockwise size={16} />}
        size="compact-sm"
        onClick={onReset}
      >
        <Trans>Reset</Trans>
      </Button>
      <Button
        variant="outline"
        color="neutral"
        leftSection={<IconFolderOpen size={16} />}
        size="compact-sm"
        onClick={onOpenDatasetModal}
      >
        <Trans>Open</Trans>
      </Button>
    </>
  );
}
