import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { buildChatSessionRuntimeKey } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";
import { ChatSessionRuntimeScope } from "@/components/ChatPanel/useAvandarChatRuntime/ChatSessionRuntimeProvider/ChatSessionRuntimeScope";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Provides an isolated `useAvandarChatRuntime` instance for the currently
 * selected workspace, user, and chat session. Switching owners or sessions
 * unmounts the outgoing scope so its thread persists and cancels without
 * resetting its active repository or sharing its abort controller.
 */
export function ChatSessionRuntimeProvider({
  children,
}: Readonly<Props>): ReactNode {
  const workspaceId = useCurrentWorkspace().id;
  const userId = useCurrentUser()?.id;
  const sessionId = useChatSessions()?.index.selectedId;
  const runtimeKey = buildChatSessionRuntimeKey({
    workspaceId,
    userId,
    sessionId,
  });
  return (
    <ChatSessionRuntimeScope key={runtimeKey}>
      {children}
    </ChatSessionRuntimeScope>
  );
}
