import { Combobox } from "@mantine/core";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;
  isAttached: boolean;
  children: ReactNode;
};

/** An option the user cannot pick again once it is attached. */
export function ChatContextOption({
  gadgetRef,
  isAttached,
  children,
}: Props): ReactNode {
  return (
    <Combobox.Option
      value={ChatMentionToken.buildRefKey(gadgetRef)}
      disabled={isAttached}
      aria-disabled={isAttached || undefined}
    >
      {children}
    </Combobox.Option>
  );
}
