import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { DesktopCloseDialogActions } from "./DesktopCloseDialogActions/DesktopCloseDialogActions";
import type { CloseReason } from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode, RefObject } from "react";

type CloseReasonCopy = {
  title: MessageDescriptor;
  description: MessageDescriptor;
  confirmLabel: MessageDescriptor;
};

type Props = {
  reason: CloseReason;
  titleId: string;
  descriptionId: string;
  stayButtonRef: RefObject<HTMLButtonElement | null>;
  confirmButtonRef: RefObject<HTMLButtonElement | null>;
  isSubmitting: boolean;
  hasReplyError: boolean;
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

/**
 * Message and actions inside the close confirmation. Rendered by
 * `DesktopCloseDialog`, which owns the ARIA IDs and focus refs passed in.
 */
export function DesktopCloseDialogContent({
  reason,
  titleId,
  descriptionId,
  stayButtonRef,
  confirmButtonRef,
  isSubmitting,
  hasReplyError,
  onStay,
  onConfirm,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const copy = CLOSE_REASON_COPY[reason];

  return (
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
              Could not confirm your choice with Avandar Desktop. Select Stay or
              try again.
            </Trans>
          </Text>
        ) : null}
      </Stack>
      <DesktopCloseDialogActions
        stayButtonRef={stayButtonRef}
        confirmButtonRef={confirmButtonRef}
        confirmLabel={i18n._(copy.confirmLabel)}
        isSubmitting={isSubmitting}
        onStay={onStay}
        onConfirm={onConfirm}
      />
    </Stack>
  );
}
