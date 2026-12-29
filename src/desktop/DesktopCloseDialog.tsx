import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { useEffect, useId, useRef, useState } from "react";
import css from "./DesktopStart.module.css";
import type {
  CloseReason,
  HostClosePayload,
} from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { MouseEvent, ReactNode } from "react";

type CloseReasonCopy = {
  title: MessageDescriptor;
  description: MessageDescriptor;
  confirmLabel: MessageDescriptor;
};

type Props = {
  request: HostClosePayload;
  isSubmitting: boolean;
  hasReplyError?: boolean;
  onStay: () => void;
  onConfirm: () => void;
};

const CLOSE_REASON_COPY: Record<CloseReason, CloseReasonCopy> = {
  window: {
    title: msg`Close window?`,
    description: msg`You have unsaved changes or an import in progress. Closing now may interrupt your work.`,
    confirmLabel: msg`Close window`,
  },
  quit: {
    title: msg`Quit Avandar?`,
    description: msg`You have unsaved changes or an import in progress. Quitting now may interrupt your work.`,
    confirmLabel: msg`Quit Avandar`,
  },
  restart: {
    title: msg`Restart Avandar?`,
    description: msg`You have unsaved changes or an import in progress. Restarting now may interrupt your work.`,
    confirmLabel: msg`Restart Avandar`,
  },
  update: {
    title: msg`Restart to update Avandar?`,
    description: msg`You have unsaved changes or an import in progress. Restarting to install the update may interrupt your work.`,
    confirmLabel: msg`Restart to update`,
  },
};

function _restorePreviousFocus(previous: Element | null): void {
  if (previous instanceof HTMLElement && previous.isConnected) {
    previous.focus();
  }
}

function _getEnabledButtons(
  buttons: readonly (HTMLButtonElement | null)[],
): HTMLButtonElement[] {
  return buttons.filter((button): button is HTMLButtonElement => {
    return button !== null && !button.disabled;
  });
}

function _trapDialogTabKey(options: {
  event: globalThis.KeyboardEvent;
  dialog: HTMLDivElement | null;
  buttons: readonly (HTMLButtonElement | null)[];
}): void {
  const { event, dialog, buttons } = options;
  event.preventDefault();
  const focusables = _getEnabledButtons(buttons);
  if (focusables.length === 0) {
    dialog?.focus();
    return;
  }
  const active = document.activeElement;
  const currentIndex =
    active instanceof HTMLButtonElement ? focusables.indexOf(active) : -1;
  if (currentIndex === -1) {
    const target = event.shiftKey
      ? focusables[focusables.length - 1]
      : focusables[0];
    target?.focus();
    return;
  }
  const count = focusables.length;
  const step = event.shiftKey ? -1 : 1;
  const nextIndex = (currentIndex + step + count) % count;
  focusables[nextIndex]?.focus();
}

function _getCurrentActiveElement(): Element | null {
  return typeof document === "undefined" ? null : document.activeElement;
}

/**
 * Accessible CSS-Module alertdialog asking the user to Stay or confirm closing
 * when the desktop host reports an active close, quit, restart, or update
 * confirmation request.
 *
 * Rendered as a sibling of `<main>` via `DesktopShellLayout` without Mantine
 * `Modal` so no un-nonced runtime style tags are injected under strict CSP.
 */
export function DesktopCloseDialog({
  request,
  isSubmitting,
  hasReplyError = false,
  onStay,
  onConfirm,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const stayButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const [previousFocus] = useState<Element | null>(_getCurrentActiveElement);
  const copy = CLOSE_REASON_COPY[request.reason];

  useEffect(() => {
    stayButtonRef.current?.focus();
  }, [request.id]);

  useEffect(() => {
    return () => {
      _restorePreviousFocus(previousFocus);
    };
  }, [previousFocus]);

  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!isSubmitting) {
          event.preventDefault();
          onStay();
        }
        return;
      }
      if (event.key === "Tab") {
        _trapDialogTabKey({
          event,
          dialog: dialogRef.current,
          buttons: [stayButtonRef.current, confirmButtonRef.current],
        });
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, [isSubmitting, onStay]);

  const onBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      event.preventDefault();
    }
  };

  return (
    <div className={css.closeBackdrop} onMouseDown={onBackdropMouseDown}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={css.closeDialog}
      >
        <Stack gap="md">
          <Stack gap="xs">
            <Title id={titleId} order={2} size="1.125rem" fw={650}>
              {i18n._(copy.title)}
            </Title>
            <Text id={descriptionId} size="sm" c="dimmed">
              {i18n._(copy.description)}
            </Text>
            {hasReplyError ? (
              <Text size="sm" c="danger" role="alert">
                <Trans>
                  Could not send your choice to Avandar Desktop. Select Stay or
                  try closing again.
                </Trans>
              </Text>
            ) : null}
          </Stack>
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
              {i18n._(copy.confirmLabel)}
            </Button>
          </Group>
        </Stack>
      </div>
    </div>
  );
}
