import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import {
  useChatSessions,
  useChatSessionsLoad,
} from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";

/**
 * The action behind every New case type control in the Case Manager: starts
 * a case-design session and opens chat in case design. When the chats on this
 * device could not be loaded, it only opens the chat panel, which says so and
 * offers to try again.
 *
 * Undefined while the chats load, because there is no session to start yet.
 * Disable the control then.
 */
export function useStartCaseDesign(): (() => void) | undefined {
  const dispatch = ChatPanelStateManager.useDispatch();
  const sessions = useChatSessions();
  const { status } = useChatSessionsLoad();
  if (sessions) {
    return () => {
      sessions.startCaseDesignSession();
      dispatch.beginCaseDesign();
    };
  }
  return status === "failed" ? dispatch.open : undefined;
}
