import { MAX_ATTACHED_GADGETS } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { isSameStoredValue } from "@/components/ChatPanel/isSameStoredValue";
import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type {
  ChatClarifyRequest,
  ChatProposedCaseType,
} from "$/types/chat.types";
import type { ChatSessionOwner } from "@/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers";

/** Clarification carrying an optional audit log row id so telemetry can
 *  link the "shown" event with the eventual answered/cancelled outcome. */
type PendingClarification = ChatClarifyRequest & { auditId?: string };

type ChatPanelLayout = "docked" | "composer";

type ChatPanelState = {
  isOpen: boolean;
  isAvailable: boolean;
  /**
   * `composer` overlays a wider Ask Avandar panel on the slate. The AppShell
   * aside column stays at its docked width so the page does not shrink.
   */
  layout: ChatPanelLayout;
  /**
   * The chat whose cards and attachments follow. Unset while none is loaded.
   */
  openChat?: ChatSessionOwner;
  /**
   * The clarification the LLM most recently asked for, awaiting a user
   * answer. Set when the chat runtime sees `response.clarification`; cleared
   * once the user submits an answer.
   */
  pendingClarification: PendingClarification | undefined;
  /**
   * The case type draft the Case Manager model most recently proposed, awaiting
   * the user's edits. Held here rather than in the transcript so the card stays
   * editable; cleared once the user creates the case type or dismisses it.
   */
  pendingCaseTypeDraft: ChatProposedCaseType | undefined;
  /**
   * Gadgets the user attached to the chat, sent to the agent with every
   * turn until removed. At most five, refs only. `useAvandarChatRuntime`
   * loads and saves it per workspace and user, and a new chat empties it.
   */
  contextTray: readonly Gadget.Ref[];
};

const initialState: ChatPanelState = {
  isOpen: false,
  isAvailable: true,
  layout: "docked",
  pendingClarification: undefined,
  pendingCaseTypeDraft: undefined,
  contextTray: [],
};

/**
 * State manager for the AppShell's right-side chat panel ("Ask Avandar").
 *
 * Tracks whether the Aside slot is open or collapsed, whether the panel is
 * available on the current route (`isAvailable`), the Case Manager composer
 * overlay layout, and the inline clarification and case type draft flows.
 *
 * Persistence to `localStorage` is handled by `ChatPanelProvider`, which wraps
 * this manager's `Provider`. Outside that provider, `defaultState.isAvailable`
 * is `false` so shared UI (e.g. AppToolbar) can hide the chat toggle.
 */
export const ChatPanelStateManager = createAppStateManager({
  name: "ChatPanel",
  initialState,
  defaultState: {
    isOpen: false,
    isAvailable: false,
    layout: "docked",
    pendingClarification: undefined,
    pendingCaseTypeDraft: undefined,
    contextTray: [],
  },
  actions: {
    open: (state: ChatPanelState) => {
      return { ...state, isOpen: true };
    },
    close: (state: ChatPanelState) => {
      return { ...state, isOpen: false, layout: "docked" };
    },
    toggle: (state: ChatPanelState) => {
      return {
        ...state,
        isOpen: !state.isOpen,
        layout: state.isOpen ? "docked" : state.layout,
      };
    },
    collapseComposer: (state: ChatPanelState) => {
      return { ...state, layout: "docked" };
    },
    beginCaseDesign: (state: ChatPanelState) => {
      return {
        ...state,
        isOpen: true,
        layout: "composer",
        pendingClarification: undefined,
        pendingCaseTypeDraft: undefined,
      };
    },
    /** Forgets what belongs to one chat, for when no chat is loaded. */
    clearChat: (state: Readonly<ChatPanelState>) => {
      return {
        ...state,
        openChat: undefined,
        pendingClarification: undefined,
        pendingCaseTypeDraft: undefined,
        contextTray: initialState.contextTray,
      };
    },
    setOpenChat: (
      state: Readonly<ChatPanelState>,
      openChat: ChatSessionOwner | undefined,
    ) => {
      return { ...state, openChat };
    },
    setPendingClarification: (
      state: Readonly<ChatPanelState>,
      pendingClarification: PendingClarification | undefined,
    ) => {
      return { ...state, pendingClarification };
    },
    setPendingCaseTypeDraft: (
      state: Readonly<ChatPanelState>,
      pendingCaseTypeDraft: ChatProposedCaseType | undefined,
    ) => {
      return { ...state, pendingCaseTypeDraft };
    },
    /**
     * Takes a draft off the panel after its case type was created. Another
     * chat can be open by then, or the same chat with another draft, and both
     * keep theirs.
     */
    removeCreatedCaseTypeDraft: (
      state: Readonly<ChatPanelState>,
      created: Readonly<{
        chat: ChatSessionOwner | undefined;
        draft: ChatProposedCaseType;
      }>,
    ) => {
      return isSameStoredValue({
        left: [state.openChat, state.pendingCaseTypeDraft],
        right: [created.chat, created.draft],
      })
        ? { ...state, pendingCaseTypeDraft: undefined }
        : state;
    },
    addToContextTray: (state: Readonly<ChatPanelState>, ref: Gadget.Ref) => {
      const key = ChatMentionToken.buildRefKey(ref);
      const isAttached = state.contextTray.some((item) => {
        return ChatMentionToken.buildRefKey(item) === key;
      });
      return isAttached || state.contextTray.length >= MAX_ATTACHED_GADGETS
        ? state
        : { ...state, contextTray: [...state.contextTray, ref] };
    },
    removeFromContextTray: (
      state: Readonly<ChatPanelState>,
      ref: Gadget.Ref,
    ) => {
      const key = ChatMentionToken.buildRefKey(ref);
      return {
        ...state,
        contextTray: state.contextTray.filter((item) => {
          return ChatMentionToken.buildRefKey(item) !== key;
        }),
      };
    },
    setContextTray: (
      state: Readonly<ChatPanelState>,
      contextTray: readonly Gadget.Ref[],
    ) => {
      return { ...state, contextTray };
    },
  },
});
