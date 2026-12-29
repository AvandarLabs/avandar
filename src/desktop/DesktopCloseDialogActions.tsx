import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode, RefObject } from "react";

type Props = {
  stayButtonRef: RefObject<HTMLButtonElement | null>;
  confirmButtonRef: RefObject<HTMLButtonElement | null>;
  confirmLabel: string;
  isSubmitting: boolean;
  onStay: () => void;
  onConfirm: () => void;
};

/**
 * Stay and confirm buttons of the close confirmation. Rendered by
 * `DesktopCloseDialogContent` with the focus refs `DesktopCloseDialog` owns.
 */
export function DesktopCloseDialogActions({
  stayButtonRef,
  confirmButtonRef,
  confirmLabel,
  isSubmitting,
  onStay,
  onConfirm,
}: Props): ReactNode {
  return (
    <Group justify="flex-end" gap="sm">
      <Button
        ref={stayButtonRef}
        type="button"
        variant="default"
        radius="sm"
        disabled={isSubmitting}
        onClick={onStay}
      >
        <Trans>Stay</Trans>
      </Button>
      <Button
        ref={confirmButtonRef}
        type="button"
        color="danger"
        variant="filled"
        radius="sm"
        loading={isSubmitting}
        disabled={isSubmitting}
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
    </Group>
  );
}
