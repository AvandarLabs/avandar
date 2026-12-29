import { MessagePrimitive, useMessage } from "@assistant-ui/react";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatActionRecordRow } from "@/components/ChatPanel/ChatThread/ChatActionRecordRow/ChatActionRecordRow";
import { isHiddenChatThreadMessage } from "@/components/ChatPanel/ChatThread/isHiddenChatThreadMessage";
import { UserMessageTextPart } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessageTextPart";
import css from "./UserMessage.module.css";

/**
 * Renders a single user turn in the thread. An answer to a question card,
 * and a message one of the chat's own buttons sent, show as a dimmed
 * record. Anything the user typed shows in a bubble, whose content
 * `MessagePrimitive.Parts` draws with gadget mentions as chips. Selected by
 * `ThreadPrimitive.Messages` for messages with the `user` role.
 */
export function UserMessage(): React.ReactNode {
  const isHidden = useMessage(isHiddenChatThreadMessage);
  const metadata = useMessage((message) => {
    return message.metadata;
  });
  const content = useMessage((message) => {
    return message.content;
  });
  if (isHidden) {
    return null;
  }
  const record = ChatActionRecord.getFromMessage({ metadata, content });
  return record ? (
    <MessagePrimitive.Root className={css.userMessageRecord}>
      <ChatActionRecordRow record={record} />
    </MessagePrimitive.Root>
  ) : (
    <MessagePrimitive.Root className={css.userMessageRow}>
      <div className={css.userMessageBubble}>
        <MessagePrimitive.Parts components={{ Text: UserMessageTextPart }} />
      </div>
    </MessagePrimitive.Root>
  );
}
