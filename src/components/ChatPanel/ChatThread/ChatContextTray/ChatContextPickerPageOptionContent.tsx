import { useLingui } from "@lingui/react/macro";
import { Skeleton, VisuallyHidden } from "@mantine/core";
import { useEffect } from "react";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ChatContextOption } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextOption";
import { ChatContextOptionBody } from "@/components/ChatPanel/ChatThread/ChatContextTray/ChatContextOptionBody";
import { GADGET_REGISTRY } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ReactNode } from "react";

/** Inputs accepted by chat context picker page option. */
export type ChatContextPickerPageOptionProps = {
  gadgetRef: Gadget.Ref;
  isAttached: boolean;
  /** Told whether the user cannot open this item, once that is known. */
  onLockedChange: (key: string, isLocked: boolean) => void;
};

/** Loads one page gadget's summary and renders it as a picker option. */
export function ChatContextPickerPageOptionContent({
  gadgetRef,
  isAttached,
  onLockedChange,
}: ChatContextPickerPageOptionProps): ReactNode {
  const { i18n } = useLingui();
  const definition = GADGET_REGISTRY[gadgetRef.gadgetType];
  const summary = definition.useGadgetSummary(gadgetRef, { withFacts: false });
  const key = ChatMentionToken.buildRefKey(gadgetRef);
  const isLocked = summary.status === "unavailable";
  useEffect(
    function reportLocked() {
      onLockedChange(key, isLocked);
    },
    [onLockedChange, key, isLocked],
  );
  if (isLocked) {
    return null;
  }
  const label =
    summary.status === "available" ? (
      summary.name
    ) : (
      <>
        <Skeleton height={12} width={120} radius="xs" aria-hidden />
        <VisuallyHidden>{i18n._(definition.loadingLabel)}</VisuallyHidden>
      </>
    );
  return (
    <ChatContextOption gadgetRef={gadgetRef} isAttached={isAttached}>
      <ChatContextOptionBody
        Icon={definition.Icon}
        label={label}
        detail={i18n._(definition.label)}
        isAttached={isAttached}
      />
    </ChatContextOption>
  );
}
