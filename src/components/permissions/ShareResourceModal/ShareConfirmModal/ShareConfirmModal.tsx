import { Trans } from "@lingui/react/macro";
import { Button, Group, Modal, Text, useModalCloseGuard } from "@mantine/core";
import { useRef } from "react";
import type { ReactNode } from "react";

type Props = {
  isOpen: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Asks the user to confirm a risky change from inside the share modal, such as
 * taking away other people's access. Escape closes the confirmation and leaves
 * the share modal open.
 *
 * Keep it rendered and toggle `isOpen`, so cancelling returns focus to the
 * control that opened it. Do not use `modals.openConfirmModal` for this: the
 * modals manager shows one modal at a time, so it would unmount the share modal
 * and drop its unsaved choices.
 */
export function ShareConfirmModal({
  isOpen,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: Readonly<Props>): ReactNode {
  // Both modals listen for Escape on the window. This registers with the modal
  // AROUND this component, which must ignore the key while this one is open.
  useModalCloseGuard(() => {
    return !isOpen;
  });

  const anchorRef = useRef<HTMLSpanElement>(null);
  const onConfirmClick = (): void => {
    // Confirming often disables or removes the control that opened this, so
    // focus cannot go back to it. Left alone it would drop to the page, and
    // the next Tab would land behind the surrounding modal.
    anchorRef.current
      ?.closest<HTMLElement>('[role="dialog"]')
      ?.focus({ preventScroll: true });
    onConfirm();
  };

  return (
    <>
      {/* The modal below is a portal. This marks where it was placed. */}
      <span ref={anchorRef} hidden />
      <Modal opened={isOpen} onClose={onCancel} title={title}>
        <Text size="sm" mb="md">
          {body}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
          <Button color="danger" onClick={onConfirmClick}>
            {confirmLabel}
          </Button>
        </Group>
      </Modal>
    </>
  );
}
