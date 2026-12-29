import { useLingui } from "@lingui/react/macro";
import { CloseButton } from "@mantine/core";
import { GADGET_REGISTRY } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ReactNode } from "react";

/** Inputs accepted by chat context tray remove button. */
export type ChatContextTrayRemoveButtonProps = {
  gadgetRef: Gadget.Ref;
  onRemove: (ref: Gadget.Ref) => void;
};

/** Close button labelled with the resolved gadget summary name. */
export function ChatContextTrayRemoveButtonContent({
  gadgetRef,
  onRemove,
}: ChatContextTrayRemoveButtonProps): ReactNode {
  const { t } = useLingui();
  const summary = GADGET_REGISTRY[gadgetRef.gadgetType].useGadgetSummary(
    gadgetRef,
    { withFacts: false },
  );
  const name = summary.status === "available" ? summary.name : undefined;
  return (
    <CloseButton
      size="xs"
      aria-label={
        name === undefined
          ? t`Remove from context`
          : t`Remove ${name} from context`
      }
      onClick={() => {
        onRemove(gadgetRef);
      }}
    />
  );
}
