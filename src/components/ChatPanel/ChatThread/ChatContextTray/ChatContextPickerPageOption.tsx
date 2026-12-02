import {
  ChatContextPickerPageOptionContent,
  type ChatContextPickerPageOptionProps,
} from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerPageOptionContent";
import type { ReactNode } from "react";

/**
 * A gadget on the current page, named from its summary since the page
 * holds only its ref. A gadget the user cannot open is left out.
 */
export function ChatContextPickerPageOption(
  props: ChatContextPickerPageOptionProps,
): ReactNode {
  // Each type calls different hooks, so a type change in place remounts.
  return (
    <ChatContextPickerPageOptionContent
      key={props.gadgetRef.gadgetType}
      {...props}
    />
  );
}
