import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  count: number;
  canCopy: boolean;
  isWorking: boolean;
  onStay: () => void;
  onKeep: () => void;
  onDelete: () => void;
};

/** Renders the choices for held edits in LeavePageDialogContent. */
export function HeldPageDialogActions(props: Readonly<Props>): ReactNode {
  const { count, canCopy, isWorking, onStay, onKeep, onDelete } = props;
  const { t } = useLingui();
  return (
    <Stack gap="md">
      <Group gap="sm" align="center">
        {canCopy ? (
          <Button
            data-autofocus
            variant="filled"
            loading={isWorking}
            onClick={onKeep}
          >
            {count > 1 ? t`Keep them as copies` : t`Keep mine as a copy`}
          </Button>
        ) : null}
        <Button
          variant="subtle"
          color="danger"
          disabled={isWorking}
          onClick={onDelete}
        >
          {count > 1 ? t`Delete them` : t`Delete my version`}
        </Button>
      </Group>
      <Group justify="end">
        <Button
          data-autofocus={canCopy ? undefined : true}
          variant="default"
          onClick={onStay}
        >{t`Stay`}</Button>
      </Group>
    </Stack>
  );
}
