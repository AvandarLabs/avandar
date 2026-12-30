import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { noneOfAboveLabel } from "$/copy/noneOfAboveLabel";
import css from "./ChatActionRecordRow.module.css";
import type { ChatActionRecordData } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import type { ReactNode } from "react";

type Props = {
  record: ChatActionRecordData;
};

/** The words for what the user did, in the user's language. */
function useActionText(record: ChatActionRecordData): string {
  const { t } = useLingui();
  return match(record)
    .with(
      { kind: "clarification-answer", answer: { kind: "picked" } },
      ({ answer }) => {
        const answerText = answer.text;
        return t`You chose "${answerText}"`;
      },
    )
    .with(
      { kind: "clarification-answer", answer: { kind: "none-of-above" } },
      () => {
        const answerText = noneOfAboveLabel();
        return t`You chose "${answerText}"`;
      },
    )
    .with(
      { kind: "clarification-answer", answer: { kind: "typed" } },
      ({ answer }) => {
        const answerText = answer.text;
        return t`You answered "${answerText}"`;
      },
    )
    .with({ kind: "different-lookup" }, () => {
      return t`You asked to search your data a different way`;
    })
    .with({ kind: "fix-failed-query" }, () => {
      return t`You asked to fix the error`;
    })
    .exhaustive();
}

/**
 * What the user did in a chat turn, as dimmed text with no bubble: the
 * question Avandar asked, when it is known, above the answer they gave.
 * `UserMessage` draws this instead of a bubble.
 */
export function ChatActionRecordRow({ record }: Readonly<Props>): ReactNode {
  const actionText = useActionText(record);
  const question =
    record.kind === "clarification-answer" ? record.question : undefined;
  return (
    <div className={css.chatActionRecordRow} data-testid="chat-action-record">
      <IconCheck
        size={14}
        className={css.chatActionRecordRowIcon}
        aria-hidden
      />
      <div className={css.chatActionRecordRowLines}>
        {question ? (
          <Text size="sm" c="neutral.6">
            {question}
          </Text>
        ) : null}
        <Text size="sm" c="neutral.7">
          {actionText}
        </Text>
      </div>
    </div>
  );
}
