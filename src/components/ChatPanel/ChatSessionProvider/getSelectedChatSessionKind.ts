import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";

/**
 * Kind of the selected session, or `data` while identity is missing or the
 * selected row is gone.
 */
export function getSelectedChatSessionKind(
  sessions: ChatSessionActions | undefined,
): ChatSessionKind {
  if (sessions === undefined) {
    return "data";
  }
  return sessions.index.sessions[sessions.index.selectedId]?.kind ?? "data";
}
