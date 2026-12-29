import { Combobox } from "@mantine/core";
import { MAX_ATTACHED_GADGETS } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatContextPickerDropdown } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerDropdown";
import { ChatContextPickerTrigger } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerTrigger";
import { useChatContextPickerState } from "@/components/ChatPanel/ChatThread/ChatContextTray/useChatContextPickerState";
import type { ReactNode, RefObject } from "react";

/** The dropdown is wider than the button, to fit a name and its detail. */
const PICKER_WIDTH = 320;

type Props = {
  /** The "Add context" button, for the tray to return focus to it. */
  triggerRef: RefObject<HTMLButtonElement | null>;
};

/**
 * "Add context": a button that opens a searchable list of the chat's gadget
 * types (never a case), with this page's gadgets first while the search is
 * blank. Picking one attaches it to the chat and closes the list; an item
 * already attached is shown as "Added" and cannot be picked again.
 */
export function ChatContextPicker({ triggerRef }: Props): ReactNode {
  const { contextTray } = ChatPanelStateManager.useState();
  const dispatch = ChatPanelStateManager.useDispatch();
  const state = useChatContextPickerState();
  const { combobox, listing } = state;
  const closeAndFocusTrigger = (): void => {
    combobox.closeDropdown();
    triggerRef.current?.focus();
  };

  return (
    <Combobox
      store={combobox}
      position="top-start"
      width={PICKER_WIDTH}
      onOptionSubmit={(value) => {
        const ref = listing.refsByKey.get(value);
        if (ref) {
          dispatch.addToContextTray(ref);
        }
        closeAndFocusTrigger();
      }}
    >
      <ChatContextPickerTrigger
        combobox={combobox}
        listId={state.listId}
        isTrayFull={contextTray.length >= MAX_ATTACHED_GADGETS}
        triggerRef={triggerRef}
      />
      <ChatContextPickerDropdown
        state={state}
        attachedKeys={new Set(contextTray.map(ChatMentionToken.buildRefKey))}
        onEscape={closeAndFocusTrigger}
      />
    </Combobox>
  );
}
