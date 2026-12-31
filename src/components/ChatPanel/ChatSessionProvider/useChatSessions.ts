import { noop } from "@avandar/utils";
import { createContext, useContext } from "react";
import type { LocalRecordCacheStatus } from "@/clients/localRecords/createLocalRecordCache";
import type { ChatSessionIndex } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";

/** The session index and mutations shared by the panel and case manager. */
export type ChatSessionActions = {
  index: ChatSessionIndex;
  startDataSession: () => void;
  startCaseDesignSession: () => void;
  selectSession: (sessionId: string) => void;
  archiveSession: (sessionId: string) => void;
  reopenSession: (sessionId: string) => void;
  deleteArchivedSession: (sessionId: string) => void;
  setSessionTitle: (sessionId: string, title: string) => void;
};

/** Whether the chats on this device can be shown yet. */
export type ChatSessionsLoad = {
  status: LocalRecordCacheStatus;
  /** Reads the chats again after a failure. */
  retry: () => void;
};

const MISSING_PROVIDER = Symbol("missing ChatSessionProvider");

/** Supplies the current chat session index to chat and case-manager UI. */
export const ChatSessionContext = createContext<
  ChatSessionActions | undefined | typeof MISSING_PROVIDER
>(MISSING_PROVIDER);

/** Supplies how far the chats on this device have loaded. */
export const ChatSessionsLoadContext = createContext<ChatSessionsLoad>({
  status: "loading",
  retry: noop,
});

/**
 * Tells why `useChatSessions` returns undefined, so that a screen or a
 * control can tell chats that are still loading from chats that cannot be
 * read.
 */
export function useChatSessionsLoad(): ChatSessionsLoad {
  return useContext(ChatSessionsLoadContext);
}

/**
 * Reads the shared chat sessions. Returns undefined while identity is absent
 * or the chats are not loaded, and throws when no `ChatSessionProvider` is
 * mounted.
 */
export function useChatSessions(): ChatSessionActions | undefined {
  const sessions = useContext(ChatSessionContext);
  if (sessions === MISSING_PROVIDER) {
    throw new Error(
      "useChatSessions must be used inside <ChatSessionProvider>",
    );
  }
  return sessions;
}
