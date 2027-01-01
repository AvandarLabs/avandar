import { useEffect, useMemo, useState } from "react";
import { useLocalRecords } from "@/clients/localRecords/useLocalRecords";
import {
  addChatSession,
  reopenChatSession,
  selectChatSession,
  setChatSessionTitle,
} from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import {
  ChatSessionContext,
  ChatSessionsLoadContext,
  type ChatSessionActions,
} from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import {
  archiveStoredChatSession,
  commitChatSessionIndex,
  deleteStoredChatSession,
  loadChatSessions,
} from "@/components/ChatPanel/ChatSessionStore/ChatSessionStore";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import type { ChatSessionIndex } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type Props = {
  workspaceId: string;
  children: ReactNode;
};

type SessionIdentity = {
  workspaceId: string;
  userId: string;
};

type LoadedIndex = {
  identityKey: string;
  index: ChatSessionIndex;
};

type IndexUpdate = (index: ChatSessionIndex) => ChatSessionIndex;
type UpdateIndex = (getNextIndex: IndexUpdate) => void;

function _makeIndexUpdater({
  identityKey,
  setLoaded,
}: {
  identityKey: string;
  setLoaded: Dispatch<SetStateAction<LoadedIndex | undefined>>;
}): UpdateIndex {
  return (getNextIndex) => {
    setLoaded((current) => {
      if (!current || current.identityKey !== identityKey) {
        return current;
      }
      return { identityKey, index: getNextIndex(current.index) };
    });
  };
}

function _createStartActions(
  commit: UpdateIndex,
): Pick<ChatSessionActions, "startDataSession" | "startCaseDesignSession"> {
  const addSession = (kind: "data" | "case-design") => {
    commit((index) => {
      return addChatSession(index, { id: crypto.randomUUID(), kind });
    });
  };
  return {
    startDataSession: () => {
      addSession("data");
    },
    startCaseDesignSession: () => {
      addSession("case-design");
    },
  };
}

function _createStoredActions({
  identity,
  update,
  commit,
}: {
  identity: Readonly<SessionIdentity>;
  update: UpdateIndex;
  commit: UpdateIndex;
}): Omit<
  ChatSessionActions,
  "index" | "startDataSession" | "startCaseDesignSession"
> {
  return {
    selectSession: (sessionId) => {
      commit((index) => {
        return selectChatSession(index, sessionId);
      });
    },
    archiveSession: (sessionId) => {
      update((index) => {
        return archiveStoredChatSession(identity, index, sessionId);
      });
    },
    reopenSession: (sessionId) => {
      commit((index) => {
        return reopenChatSession(index, sessionId);
      });
    },
    deleteArchivedSession: (sessionId) => {
      update((index) => {
        return deleteStoredChatSession(identity, index, sessionId);
      });
    },
    setSessionTitle: (sessionId, title) => {
      commit((index) => {
        return setChatSessionTitle(index, { sessionId, title });
      });
    },
  };
}

function _createActions({
  identity,
  identityKey,
  setLoaded,
}: {
  identity: Readonly<SessionIdentity>;
  identityKey: string;
  setLoaded: Dispatch<SetStateAction<LoadedIndex | undefined>>;
}): Omit<ChatSessionActions, "index"> {
  const update = _makeIndexUpdater({ identityKey, setLoaded });
  const commit = (getNextIndex: IndexUpdate) => {
    update((index) => {
      return commitChatSessionIndex(identity, getNextIndex(index));
    });
  };
  return {
    ..._createStartActions(commit),
    ..._createStoredActions({ identity, update, commit }),
  };
}

/**
 * Provides the loaded chat session index and mutations for one workspace. The
 * index stays undefined until the person's chats and trays can all be read,
 * so no part of the panel shows an empty history before that.
 */
export function ChatSessionIndexProvider({
  workspaceId,
  children,
}: Readonly<Props>): ReactNode {
  const userId = useCurrentUser()?.id ?? "";
  const identityKey = `${workspaceId}:${userId}`;
  const identity = { workspaceId, userId };
  const [loaded, setLoaded] = useState<LoadedIndex>();
  const { status, retry } = useLocalRecords(identity);
  const load = useMemo(() => {
    return { status, retry };
  }, [retry, status]);

  useEffect(() => {
    if (status !== "ready") {
      setLoaded(undefined);
      return;
    }
    setLoaded({
      identityKey,
      index: loadChatSessions({ workspaceId, userId }),
    });
  }, [identityKey, status, userId, workspaceId]);

  const index =
    status === "ready" && loaded?.identityKey === identityKey
      ? loaded.index
      : undefined;
  const value = index
    ? {
        index,
        ..._createActions({ identity, identityKey, setLoaded }),
      }
    : undefined;
  return (
    <ChatSessionsLoadContext.Provider value={load}>
      <ChatSessionContext.Provider value={value}>
        {children}
      </ChatSessionContext.Provider>
    </ChatSessionsLoadContext.Provider>
  );
}
