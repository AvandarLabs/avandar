import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isWorking: boolean;
  onStay: () => void;
  onLeave: () => void;
};

/** Gives LeavePageDialogContent the choices for unsaved edits or pictures. */
export function LeavePageDialogActions({
  isWorking,
  onStay,
  onLeave,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Group justify="end" gap="sm">
      <Button
        data-autofocus
        variant="filled"
        disabled={isWorking}
        onClick={onStay}
      >{t`Stay`}</Button>
      <Button
        variant="default"
        disabled={isWorking}
        onClick={onLeave}
      >{t`Leave anyway`}</Button>
    </Group>
  );
}
