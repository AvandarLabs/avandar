import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";

/**
 * Kind of the selected session, or `data` while identity is missing or the
 * selected row is gone. For example, choosing composer copy or the opening
 * progress words for the selected session.
 */
export function getSelectedChatSessionKindFromSessions(
  sessions: ChatSessionActions | undefined,
): ChatSessionKind {
  return sessions === undefined
    ? "data"
    : (sessions.index.sessions[sessions.index.selectedId]?.kind ?? "data");
}
