import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { DashboardRenameLegacyAssistant } from "./DashboardRenameLegacyAssistant";
import type { ThreadMessageLike } from "@assistant-ui/react";
import type { ReactElement } from "react";

type Props = { messages: ThreadMessageLike[] };

/**
 * Renders stored assistant content through the real transcript text renderer.
 */
export function DashboardRenameLegacyThread({
  messages,
}: Readonly<Props>): ReactElement {
  const runtime = useLocalRuntime(
    {
      run: async () => {
        return { content: [] };
      },
    },
    { initialMessages: messages },
  );
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Messages
        components={{
          AssistantMessage: DashboardRenameLegacyAssistant,
          UserMessage: () => {
            return null;
          },
        }}
      />
    </AssistantRuntimeProvider>
  );
}
