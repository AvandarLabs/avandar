import { NodeViewWrapper } from "@tiptap/react";
import { clsx } from "clsx";
import { GadgetActionsMenu } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetActionsMenu";
import { UnknownGadgetChip } from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import { createGadgetRefFromAttrs } from "@/components/RichText/Gadget/GadgetNodes/createGadgetRefFromAttrs";
import classes from "@/components/RichText/Gadget/GadgetNodes/GadgetNodes.module.css";
import type { NodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

/** TipTap NodeView renderer for an inline gadget link node. */
export function GadgetLinkView({
  node,
  editor,
  getPos,
  selected,
}: NodeViewProps): ReactNode {
  const gadgetRef = createGadgetRefFromAttrs(node.attrs);
  return (
    <NodeViewWrapper as="span" className={clsx(selected && classes.selected)}>
      {gadgetRef ? (
        <GadgetActionsMenu
          gadgetRef={gadgetRef}
          display="link"
          editor={editor}
          getPos={getPos}
        />
      ) : (
        <UnknownGadgetChip />
      )}
    </NodeViewWrapper>
  );
}
