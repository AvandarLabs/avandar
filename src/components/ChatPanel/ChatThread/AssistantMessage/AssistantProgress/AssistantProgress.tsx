import { useMessage } from "@assistant-ui/react";
import { AssistantProgressBody } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/AssistantProgressBody";
import type { ReactNode } from "react";

/**
 * What a running reply shows until its content arrives: moving dots and one
 * line that says what Avandar is doing. The line opens with what the user
 * just did, then follows the steps the turn reports for this reply.
 * `EmptyReply` shows this while a reply has no content yet.
 */
export function AssistantProgress(): ReactNode {
  const messageId = useMessage((message) => {
    return message.id;
  });
  return <AssistantProgressBody key={messageId} messageId={messageId} />;
}
