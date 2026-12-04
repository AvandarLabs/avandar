import { useLingui } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatContextPickerPageOption } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerPageOption";
import { ChatContextPickerResultOption } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextPickerResultOption";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { PickerListing } from "@/components/ChatPanel/ChatThread/ChatContextTray/useChatContextPickerState";
import type { ReactNode } from "react";

type GroupsProps = {
  listing: PickerListing;
  attachedKeys: ReadonlySet<string>;
  hasQuery: boolean;

  /** False when every page item is one the user cannot open. */
  hasOpenablePageRefs: boolean;
  onPageRefLockedChange: (key: string, isLocked: boolean) => void;
};

/** "On this page" while the query is blank, then "Recent" or "Results". */
export function ChatContextPickerGroups({
  listing,
  attachedKeys,
  hasQuery,
  hasOpenablePageRefs,
  onPageRefLockedChange,
}: GroupsProps): ReactNode {
  const { t } = useLingui();
  const isAttached = (ref: Gadget.Ref): boolean => {
    return attachedKeys.has(ChatMentionToken.buildRefKey(ref));
  };
  return (
    <>
      {listing.pageRefs.length > 0 ? (
        // Hidden rather than removed, so its items keep loading their names.
        <Combobox.Group label={t`On this page`} hidden={!hasOpenablePageRefs}>
          {listing.pageRefs.map((ref) => {
            return (
              <ChatContextPickerPageOption
                key={ChatMentionToken.buildRefKey(ref)}
                gadgetRef={ref}
                isAttached={isAttached(ref)}
                onLockedChange={onPageRefLockedChange}
              />
            );
          })}
        </Combobox.Group>
      ) : null}
      {listing.results.length > 0 ? (
        <Combobox.Group label={hasQuery ? t`Results` : t`Recent`}>
          {listing.results.map((result) => {
            return (
              <ChatContextPickerResultOption
                key={ChatMentionToken.buildRefKey(result.ref)}
                result={result}
                isAttached={isAttached(result.ref)}
              />
            );
          })}
        </Combobox.Group>
      ) : null}
    </>
  );
}
