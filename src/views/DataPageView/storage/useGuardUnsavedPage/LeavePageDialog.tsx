import { Modal } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

/** The question waiting for an author before dropping edits or leaving. */
export type LeavePageQuestion = { kind: "held"; ids: string[] } | { kind: "unsaved" };

type Props = {
  question: LeavePageQuestion | undefined;
  canCopy: boolean;
  isWorking: boolean;
  error: string | undefined;
  onStay: () => void;
  onKeep: () => void;
  onDelete: () => void;
  onLeave: () => void;
  onExitTransitionEnd: () => void;
};

/** Protects unsaved versions with a keyboard-accessible, explicit choice. */
export function LeavePageDialog({ question, canCopy, isWorking, error, onStay, onKeep, onDelete, onLeave, onExitTransitionEnd }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const count = question?.kind === "held" ? question.ids.length : 0;
  const held = question?.kind === "held";
  return (
    <Modal
      opened={question !== undefined}
      onClose={onStay}
      onExitTransitionEnd={onExitTransitionEnd}
      title={held ? count > 1 ? t`Keep your ${count} versions?` : t`Keep your version?` : t`Your last changes are not saved`}
      size={440}
      withCloseButton={false}
      closeOnClickOutside={!isWorking}
      closeOnEscape
    >
      <Stack gap="md">
        <Text>{held ? t`You changed this page, and someone else did too. Your version is not saved yet.` : t`If you leave now, they are lost.`}</Text>
        {error ? <Text role="alert" size="sm">{error}</Text> : null}
        {held ? (
          <Stack gap="md">
            <Group gap="sm" align="center">
              {canCopy ? <Button data-autofocus variant="filled" loading={isWorking} onClick={onKeep}>{count > 1 ? t`Keep them as copies` : t`Keep mine as a copy`}</Button> : null}
              <Button variant="subtle" color="danger" disabled={isWorking} onClick={onDelete}>{count > 1 ? t`Delete them` : t`Delete my version`}</Button>
            </Group>
            <Group justify="end"><Button data-autofocus={canCopy ? undefined : true} variant="default" onClick={onStay}>{t`Stay`}</Button></Group>
          </Stack>
        ) : (
          <Group justify="end" gap="sm">
            <Button data-autofocus variant="filled" onClick={onStay}>{t`Stay`}</Button>
            <Button variant="default" onClick={onLeave}>{t`Leave anyway`}</Button>
          </Group>
        )}
      </Stack>
    </Modal>
  );
}
