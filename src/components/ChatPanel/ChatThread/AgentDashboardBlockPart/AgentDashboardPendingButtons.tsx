import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode } from "react";

/** Confirm, held until a dashboard is picked, and Cancel. */
export function AgentDashboardPendingButtons({
  canConfirm,
  isBusy,
  onConfirm,
  onCancel,
}: {
  canConfirm: boolean;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactNode {
  const { t } = useLingui();
  return (
    <Group gap="xs">
      <Button
        size="xs"
        onClick={onConfirm}
        disabled={!canConfirm}
        loading={isBusy}
      >
        {t`Confirm`}
      </Button>
      <Button variant="subtle" size="xs" onClick={onCancel} disabled={isBusy}>
        {t`Cancel`}
      </Button>
    </Group>
  );
}
