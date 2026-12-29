import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { useEffect } from "react";
import { vi } from "vitest";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatSessionContext } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { AssistantMessage } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantMessage";
import { UserMessage } from "@/components/ChatPanel/ChatThread/UserMessage/UserMessage";
import type { StoredPendingClarification } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ThreadMessageLike,
} from "@assistant-ui/react";
import type { ReactNode } from "react";

/** Renders a local chat thread for transcript integration tests. */
export function TranscriptTestHarness({
  messages,
  adapter,
  pendingClarification,
  onRuntime,
}: Readonly<{
  messages?: ThreadMessageLike[];
  adapter?: ChatModelAdapter;
  pendingClarification?: StoredPendingClarification;
  onRuntime?: (runtime: AssistantRuntime) => void;
}>): ReactNode {
  const runtime = useLocalRuntime(
    adapter ?? { run: vi.fn() },
    messages ? { initialMessages: messages } : undefined,
  );
  useEffect(() => {
    onRuntime?.(runtime);
  }, [onRuntime, runtime]);
  return (
    <ChatPanelStateManager.Provider
      initialStateOverrides={{
        isOpen: true,
        isAvailable: true,
        layout: "docked",
        pendingClarification,
        pendingCaseTypeDraft: undefined,
        contextTray: [],
      }}
    >
      <ChatSessionContext.Provider value={undefined}>
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadPrimitive.Messages
            components={{ UserMessage, AssistantMessage }}
          />
        </AssistantRuntimeProvider>
      </ChatSessionContext.Provider>
    </ChatPanelStateManager.Provider>
  );
}
