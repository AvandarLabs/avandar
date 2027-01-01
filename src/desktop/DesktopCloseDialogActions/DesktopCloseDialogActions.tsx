import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import css from "./DesktopCloseDialogActions.module.css";
import type { ReactNode, RefObject } from "react";

type Props = {
  stayButtonRef: RefObject<HTMLButtonElement | null>;
  confirmButtonRef: RefObject<HTMLButtonElement | null>;
  confirmLabel: string;
  isSubmitting: boolean;
  onStay: () => void;
  onConfirm: () => void;
};

const ACTION_CLASS_NAMES = {
  root: css.closeDialogAction,
  label: css.closeDialogActionLabel,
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
    <Group justify="flex-end" gap="sm" wrap="wrap">
      <Button
        ref={stayButtonRef}
        type="button"
        variant="default"
        radius="sm"
        classNames={ACTION_CLASS_NAMES}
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
        classNames={ACTION_CLASS_NAMES}
        loading={isSubmitting}
        disabled={isSubmitting}
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
    </Group>
  );
}
