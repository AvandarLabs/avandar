import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import { MAX_ATTACHED_GADGETS } from "$/agent/mentions/AgentGadgetContext";
import { isChatMentionType } from "$/agent/mentions/ChatMentionToken";
import { isGadgetRef } from "$/models/gadgets/Gadget/Gadget";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";

type ChatTrayIdentity = {
  workspaceId: string;
  userId: string;
  sessionId?: string;
  project?: string;
};

function _hasIdentity(options: Readonly<ChatTrayIdentity>): boolean {
  return options.workspaceId.length > 0 && options.userId.length > 0;
}

function _getAddress(
  options: Readonly<ChatTrayIdentity>,
): LocalRecordAddress {
  const { workspaceId, userId, project, sessionId } = options;
  return {
    owner: { workspaceId, userId, project },
    kind: "ChatContextTray",
    rowId: sessionId || "legacy",
  };
}

function _isTrayRef(value: unknown): value is Gadget.Ref {
  return isGadgetRef(value) && isChatMentionType(value.gadgetType);
}

/** Copies a ref to a plain object so no extra field is ever stored. */
function _toPlainRef(ref: Gadget.Ref): Gadget.Ref {
  return {
    gadgetType: ref.gadgetType,
    gadgetId: ref.gadgetId,
    subId: ref.subId,
  };
}

function _parseStoredRefs(stored: unknown): Gadget.Ref[] {
  const refs: unknown =
    typeof stored === "object" && stored !== null && "refs" in stored
      ? stored.refs
      : [];
  return Array.isArray(refs)
    ? refs.filter(_isTrayRef).slice(0, MAX_ATTACHED_GADGETS).map(_toPlainRef)
    : [];
}

/**
 * Persists the chat's context tray per workspace, user, and optional
 * session on this device, beside the thread `ChatThreadStore` keeps.
 * Stores refs only, never names. Reading drops anything that is not a
 * chat mention ref and keeps at most five. A call with no session id
 * uses the tray from before chats had sessions.
 *
 * Open the owner in `LocalRecordCaches` before reading: until its records
 * are loaded, every tray reads as empty.
 */
export const ChatContextTrayStore = {
  /** Returns the refs in a session's tray, in the order they were added. */
  read: (options: Readonly<ChatTrayIdentity>): Gadget.Ref[] => {
    return _hasIdentity(options)
      ? _parseStoredRefs(LocalRecordCaches.read(_getAddress(options)))
      : [];
  },

  /**
   * Reads the workspace-and-user tray, ignoring any session id. Callers
   * use it to load the slot `read` uses when no session is given.
   */
  readLegacy: (options: Readonly<ChatTrayIdentity>): Gadget.Ref[] => {
    return ChatContextTrayStore.read({ ...options, sessionId: undefined });
  },

  /**
   * Replaces a session's tray. Resolves to false when storage refuses it. The
   * tray then stays readable until its owner is closed.
   */
  write: async (
    options: Readonly<ChatTrayIdentity & { refs: readonly Gadget.Ref[] }>,
  ): Promise<boolean> => {
    return (
      !_hasIdentity(options) ||
      LocalRecordCaches.write(_getAddress(options), {
        refs: options.refs.map(_toPlainRef),
      })
    );
  },

  /** Deletes a session's tray. Resolves to false when storage refuses it. */
  clear: async (options: Readonly<ChatTrayIdentity>): Promise<boolean> => {
    return (
      !_hasIdentity(options) || LocalRecordCaches.remove(_getAddress(options))
    );
  },

  /**
   * Clears the workspace-and-user tray, ignoring any session id. Callers
   * use it to discard the slot `clear` uses when no session is given.
   */
  clearLegacy: (options: Readonly<ChatTrayIdentity>): Promise<boolean> => {
    return ChatContextTrayStore.clear({ ...options, sessionId: undefined });
  },
};
