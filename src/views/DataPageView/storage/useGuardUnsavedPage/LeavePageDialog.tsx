import { Modal } from "@avandar/ui";
import { Plural, useLingui } from "@lingui/react/macro";
import { LeavePageDialogContent } from "./LeavePageDialogContent";
import type { ReactNode } from "react";

/** The question waiting for an author before dropping edits or leaving. */
export type LeavePageQuestion =
  | { kind: "held"; ids: string[] }
  | { kind: "unsaved" }
  | { kind: "pictures"; count: number };

type Props = {
  question: LeavePageQuestion | undefined;
  canCopy: boolean;
  isWorking: boolean;
  isFinalizingPictures: boolean;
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
  isFinalizingPictures,
  onStay,
  onExitTransitionEnd,
  ...choices
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const count =
    question?.kind === "held"
      ? question.ids.length
      : question?.kind === "pictures"
        ? question.count
        : 0;
  const held = question?.kind === "held";
  return (
    <Modal
      opened={question !== undefined}
      onClose={() => {
        if (!isFinalizingPictures) {
          onStay();
        }
      }}
      onExitTransitionEnd={onExitTransitionEnd}
      title={
        held ? (
          <Plural
            value={count}
            one="Keep your version?"
            other="Keep your # versions?"
          />
        ) : question?.kind === "pictures" ? (
          <Plural
            value={count}
            one="A picture is still being added"
            other="# pictures are still being added"
          />
        ) : (
          t`We couldn't confirm your last save`
        )
      }
      size={440}
      withCloseButton={false}
      closeOnClickOutside={!isWorking}
      closeOnEscape={!isFinalizingPictures}
    >
      <LeavePageDialogContent
        held={held}
        pictures={question?.kind === "pictures"}
        count={count}
        isWorking={isWorking}
        isFinalizingPictures={isFinalizingPictures}
        onStay={onStay}
        {...choices}
      />
    </Modal>
  );
}
