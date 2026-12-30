import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { HeldPageDialogActions } from "./HeldPageDialogActions";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof HeldPageDialogActions> & {
  held: boolean;
  error: string | undefined;
  onLeave: () => void;
};

/** Renders the warning and choices inside LeavePageDialog. */
export function LeavePageDialogContent(props: Readonly<Props>): ReactNode {
  const { held, error, onLeave, ...actions } = props;
  const { t } = useLingui();
  return (
    <Stack gap="md">
      <Text>
        {held
          ? t`You changed this page, and someone else did too. Your version is not saved yet.`
          : t`If you leave now, you may lose your last changes.`}
      </Text>
      {error ? (
        <Text role="alert" size="sm">
          {error}
        </Text>
      ) : null}
      {held ? (
        <HeldPageDialogActions {...actions} />
      ) : (
        <Group justify="end" gap="sm">
          <Button
            data-autofocus
            variant="filled"
            onClick={actions.onStay}
          >{t`Stay`}</Button>
          <Button variant="default" onClick={onLeave}>{t`Leave anyway`}</Button>
        </Group>
      )}
    </Stack>
  );
}
