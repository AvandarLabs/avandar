import { useLingui } from "@lingui/react/macro";
import { ChatContextOption } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextOption";
import { ChatContextOptionBody } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextOptionBody";
import { GADGET_REGISTRY } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { GadgetSearchResult } from "@/clients/gadgets/searchGadgets/searchGadgets";
import type { ReactNode } from "react";

/**
 * A search result, with its sub-label as detail, or its type's name when it
 * has none.
 */
export function ChatContextPickerResultOption({
  result,
  isAttached,
}: {
  result: GadgetSearchResult;
  isAttached: boolean;
}): ReactNode {
  const { i18n } = useLingui();
  const definition = GADGET_REGISTRY[result.ref.gadgetType];
  return (
    <ChatContextOption gadgetRef={result.ref} isAttached={isAttached}>
      <ChatContextOptionBody
        Icon={definition.Icon}
        label={result.label}
        detail={result.subLabel ?? i18n._(definition.label)}
        isAttached={isAttached}
      />
    </ChatContextOption>
  );
}
