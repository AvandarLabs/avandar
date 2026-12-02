import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  isSaving: boolean;
  isSaveDisabled: boolean;
  onSwitchToCreate: () => void;
  onCancel: () => void;
  onSave: () => void;
};

/** Footer actions for the pick-dashboard list mode of SaveToDashboardModal. */
export function SaveToDashboardListFooter({
  isSaving,
  isSaveDisabled,
  onSwitchToCreate,
  onCancel,
  onSave,
}: Props): ReactNode {
  return (
    <Group justify="space-between" mt="xs">
      <Button
        variant="subtle"
        size="sm"
        leftSection={<IconPlus size={16} />}
        onClick={onSwitchToCreate}
      >
        <Trans>Create new dashboard</Trans>
      </Button>
      <Group gap="sm">
        <Button variant="subtle" color="neutral" onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          onClick={onSave}
          disabled={isSaveDisabled}
          loading={isSaving}
        >
          <Trans>Save to dashboard</Trans>
        </Button>
      </Group>
    </Group>
  );
}
