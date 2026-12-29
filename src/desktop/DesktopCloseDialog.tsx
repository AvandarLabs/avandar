import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { useEffect, useId, useRef } from "react";
import css from "./DesktopStart.module.css";
import type {
  CloseReason,
  HostClosePayload,
} from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { KeyboardEvent, ReactNode } from "react";

type CloseReasonCopy = {
  title: MessageDescriptor;
  description: MessageDescriptor;
  confirmLabel: MessageDescriptor;
};

type Props = {
  request: HostClosePayload;
  isSubmitting: boolean;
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

/**
 * Accessible CSS-Module alertdialog asking the user to Stay or confirm closing
 * when the desktop host reports an active close, quit, restart, or update
 * confirmation request.
 *
 * Rendered by `DesktopStart` without Mantine `Modal` so no un-nonced runtime
 * style tags are injected under the strict desktop CSP.
 */
export function DesktopCloseDialog({
  request,
  isSubmitting,
  onStay,
  onConfirm,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const titleId = useId();
  const descriptionId = useId();
  const stayButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const copy = CLOSE_REASON_COPY[request.reason];

  useEffect(() => {
    const previousFocus = document.activeElement;
    stayButtonRef.current?.focus();
    return () => {
      _restorePreviousFocus(previousFocus);
    };
  }, [request.id]);

  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        event.preventDefault();
        onStay();
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, [isSubmitting, onStay]);

  const onDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") {
      return;
    }
    const stayEl = stayButtonRef.current;
    const confirmEl = confirmButtonRef.current;
    if (!stayEl || !confirmEl) {
      return;
    }
    if (event.shiftKey && document.activeElement === stayEl) {
      event.preventDefault();
      confirmEl.focus();
    } else if (!event.shiftKey && document.activeElement === confirmEl) {
      event.preventDefault();
      stayEl.focus();
    }
  };

  return (
    <div className={css.closeBackdrop}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={css.closeDialog}
        onKeyDown={onDialogKeyDown}
      >
        <Stack gap="md">
          <Stack gap="xs">
            <Title id={titleId} order={2} size="1.125rem" fw={650}>
              {i18n._(copy.title)}
            </Title>
            <Text id={descriptionId} size="sm" c="dimmed">
              {i18n._(copy.description)}
            </Text>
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
