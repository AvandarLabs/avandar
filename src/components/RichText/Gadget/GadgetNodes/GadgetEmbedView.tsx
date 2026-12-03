import { NodeViewWrapper } from "@tiptap/react";
import { clsx } from "clsx";
import { GadgetActionsMenu } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetActionsMenu";
import { GadgetCard } from "@/components/RichText/Gadget/GadgetCard/GadgetCard";
import { UnknownGadgetChip } from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import { createGadgetRefFromAttrs } from "@/components/RichText/Gadget/GadgetNodes/createGadgetRefFromAttrs";
import classes from "@/components/RichText/Gadget/GadgetNodes/GadgetNodes.module.css";
import type { NodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

/** TipTap NodeView renderer for a block gadget embed node. */
export function GadgetEmbedView({
  node,
  editor,
  getPos,
  selected,
}: NodeViewProps): ReactNode {
  const gadgetRef = createGadgetRefFromAttrs(node.attrs);
  return (
    <NodeViewWrapper
      className={clsx(classes.embed, selected && classes.selected)}
    >
      {gadgetRef ? (
        <GadgetCard
          gadgetRef={gadgetRef}
          menu={
            <GadgetActionsMenu
              gadgetRef={gadgetRef}
              display="embed"
              editor={editor}
              getPos={getPos}
            />
          }
        />
      ) : (
        <UnknownGadgetChip />
      )}
    </NodeViewWrapper>
  );
}
