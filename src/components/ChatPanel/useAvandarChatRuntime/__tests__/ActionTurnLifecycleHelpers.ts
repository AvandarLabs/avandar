import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  ACTION_PENDING_CARD,
  ACTION_QUESTION,
  ACTION_SESSION_ID,
  ACTION_USER_ID,
  ACTION_WORKSPACE_ID,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/ActionTurnLifecycleHarness";

/**
 * Seeds a saved clarification thread in ChatThreadStore for action tests.
 * For example, starting an action-turn persistence test from a saved card.
 */
export function seedSavedClarificationThread(): void {
  ChatThreadStore.writeRecord({
    workspaceId: ACTION_WORKSPACE_ID,
    userId: ACTION_USER_ID,
    sessionId: ACTION_SESSION_ID,
    messages: [
      {
        id: "user-q1",
        role: "user",
        content: [{ type: "text", text: "How many cases?" }],
      },
      {
        id: "assistant-card-1",
        role: "assistant",
        content: [{ type: "text", text: ACTION_QUESTION }],
      },
    ],
    pendingClarification: ACTION_PENDING_CARD,
  });
}
