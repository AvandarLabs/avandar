import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onRemove: () => void;
};

/**
 * Destructive remove action rendered at the bottom of `DictionaryEntryPane`.
 */
export function RemoveEntryButton({ onRemove }: Readonly<Props>): ReactNode {
  return (
    <Group>
      <Button
        variant="subtle"
        color="danger"
        leftSection={<IconTrash size={14} aria-hidden />}
        onClick={onRemove}
      >
        <Trans>Remove entry</Trans>
      </Button>
    </Group>
  );
}
