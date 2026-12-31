import { Plural, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useEffect, useRef } from "react";
import { HeldPageDialogActions } from "./HeldPageDialogActions";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof HeldPageDialogActions> & {
  held: boolean;
  pictures: boolean;
  isFinalizingPictures: boolean;
  error: string | undefined;
  onLeave: () => void;
};

/** Renders the warning and choices inside LeavePageDialog. */
export function LeavePageDialogContent({
  held,
  pictures,
  isFinalizingPictures,
  error,
  onLeave,
  ...actions
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isFinalizingPictures) {
      content.current?.focus();
    }
  }, [isFinalizingPictures]);
  return (
    <Stack
      ref={content}
      tabIndex={isFinalizingPictures ? 0 : undefined}
      gap="md"
    >
      <Text>
        {held ? (
          t`You changed this page, and someone else did too. Your version is not saved yet.`
        ) : pictures ? (
          <Plural
            value={actions.count}
            one="If you leave now, it will not be on the page."
            other="If you leave now, they will not be on the page."
          />
        ) : (
          t`If you leave now, you may lose your last changes.`
        )}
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
            disabled={actions.isWorking}
            onClick={actions.onStay}
          >{t`Stay`}</Button>
          <Button
            variant="default"
            disabled={actions.isWorking}
            onClick={onLeave}
          >{t`Leave anyway`}</Button>
        </Group>
      )}
    </Stack>
  );
}
