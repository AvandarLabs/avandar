import { GadgetEmbedActions } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetEmbedActions";
import { GadgetLinkActions } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetLinkActions";
import { useGadgetActions } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { GadgetDisplay } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;
  display: GadgetDisplay;
  editor: Editor;
  getPos: () => number | undefined;
};

/** Computes actions for a gadget node and renders the matching trigger. */
export function GadgetActionsMenuContent(props: Props): ReactNode {
  const actions = useGadgetActions(props);
  if (props.display === "embed") {
    return <GadgetEmbedActions actions={actions} />;
  }
  return <GadgetLinkActions gadgetRef={props.gadgetRef} actions={actions} />;
}
