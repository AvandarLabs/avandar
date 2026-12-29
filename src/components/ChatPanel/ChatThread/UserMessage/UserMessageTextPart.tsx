import { useMessage, useMessagePartText } from "@assistant-ui/react";
import { match } from "ts-pattern";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { noneOfAboveLabel } from "$/copy/noneOfAboveLabel";
import { getClarificationAnswerFromContent } from "$/utils/chat/clarificationAnswerFormat";
import { GadgetChip } from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import css from "./UserMessageTextPart.module.css";
import type { ReactNode } from "react";

/**
 * A user message's text with each gadget mention drawn as a chip that
 * opens the gadget, showing its current name, or its "Unavailable" label
 * when the user can no longer open it. Plain text keeps its line breaks:
 * the runs inherit the block's `white-space: pre-wrap`.
 */
export function UserMessageTextPart(): ReactNode {
  const { text } = useMessagePartText();
  const presetLabel = useMessage((message) => {
    return message.metadata.custom.clarificationPresetLabel;
  });
  if (typeof presetLabel === "string") {
    return <div className={css.messageText}>{presetLabel}</div>;
  }
  const answer = getClarificationAnswerFromContent(text);
  if (answer) {
    const display = match(answer)
      .with({ kind: "none_of_above" }, () => {
        return noneOfAboveLabel();
      })
      .with({ kind: "preset" }, { kind: "custom" }, ({ text: answerText }) => {
        return answerText;
      })
      .exhaustive();
    return <div className={css.messageText}>{display}</div>;
  }
  return (
    <div className={css.messageText}>
      {ChatMentionToken.parse(text).map((segment, index) => {
        // Segments come from the message's fixed text, so their order and
        // positions never change between renders.
        const key = `${segment.kind}-${index}`;
        return segment.kind === "text" ? (
          <span key={key}>{segment.text}</span>
        ) : (
          <GadgetChip key={key} gadgetRef={segment.ref} />
        );
      })}
    </div>
  );
}
