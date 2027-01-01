import { Plural, useLingui } from "@lingui/react/macro";
import type { LeavePageQuestion } from "./LeavePageDialog";
import type { ReactNode } from "react";

type Props = { question: LeavePageQuestion | undefined };

/** Gives LeavePageDialog the heading for the question it is asking. */
export function LeavePageDialogTitle({ question }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const count =
    question?.kind === "held"
      ? question.ids.length
      : question?.kind === "pictures"
        ? question.count
        : 0;
  if (question?.kind === "held") {
    return (
      <Plural
        value={count}
        one="Keep your version?"
        other="Keep your # versions?"
      />
    );
  }
  if (question?.kind === "pictures") {
    return (
      <Plural
        value={count}
        one="A picture is still being added"
        other="# pictures are still being added"
      />
    );
  }
  return t`We couldn't confirm your last save`;
}
