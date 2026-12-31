import { Modal } from "@avandar/ui";
import { Plural, useLingui } from "@lingui/react/macro";
import { LeavePageDialogContent } from "./LeavePageDialogContent";
import type { ReactNode } from "react";

/** The question waiting for an author before dropping edits or leaving. */
export type LeavePageQuestion =
  | { kind: "held"; ids: string[] }
  | { kind: "unsaved" };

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
export function LeavePageDialog({
  question,
  isWorking,
  onStay,
  onExitTransitionEnd,
  ...choices
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const count = question?.kind === "held" ? question.ids.length : 0;
  const held = question?.kind === "held";
  return (
    <Modal
      opened={question !== undefined}
      onClose={onStay}
      onExitTransitionEnd={onExitTransitionEnd}
      title={
        held ? (
          <Plural
            value={count}
            one="Keep your version?"
            other="Keep your # versions?"
          />
        ) : (
          t`We couldn't confirm your last save`
        )
      }
      size={440}
      withCloseButton={false}
      closeOnClickOutside={!isWorking}
      closeOnEscape
    >
      <LeavePageDialogContent
        held={held}
        count={count}
        isWorking={isWorking}
        onStay={onStay}
        {...choices}
      />
    </Modal>
  );
}
