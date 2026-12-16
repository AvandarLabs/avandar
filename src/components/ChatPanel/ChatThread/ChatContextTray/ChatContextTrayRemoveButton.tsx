import {
  ChatContextTrayRemoveButtonContent,
  type ChatContextTrayRemoveButtonProps,
} from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextTrayRemoveButtonContent";
import type { ReactNode } from "react";

/** Removes one gadget from the tray, named after the gadget it removes. */
export function ChatContextTrayRemoveButton(
  props: ChatContextTrayRemoveButtonProps,
): ReactNode {
  // Each type calls different hooks, so a type change in place remounts.
  return (
    <ChatContextTrayRemoveButtonContent
      key={props.gadgetRef.gadgetType}
      {...props}
    />
  );
}
