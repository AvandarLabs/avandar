import { GadgetActionsMenuContent } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetActionsMenuContent";
import { GadgetChip } from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { GadgetDisplay } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;
  display: GadgetDisplay;
  editor: Editor;

  /** The node's position in the document, as a node view reports it. */
  getPos: () => number | undefined;
};

/**
 * The editor's actions on a gadget node: open it in a new tab, show it as an
 * embed or a link, and copy a link to it. For a link it draws the chip
 * itself, as a button that opens the actions on hover or click and never
 * navigates; for an embed it draws a menu button for the card's header. In
 * a read-only editor a link is only the chip and an embed has no menu.
 */
export function GadgetActionsMenu(props: Props): ReactNode {
  if (!props.editor.isEditable) {
    return props.display === "link" ? (
      <GadgetChip gadgetRef={props.gadgetRef} isLinked={false} />
    ) : null;
  }
  // Each type calls different hooks, so a type change in place remounts.
  return (
    <GadgetActionsMenuContent key={props.gadgetRef.gadgetType} {...props} />
  );
}
