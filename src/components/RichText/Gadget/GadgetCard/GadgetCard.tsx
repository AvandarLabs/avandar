import { GadgetCardContent } from "@/components/RichText/Gadget/GadgetCard/GadgetCardContent";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;

  /**
   * Actions shown at the end of the header, such as the editor's menu.
   * When given, the header leaves out its Open link: the menu opens the
   * gadget itself, without leaving an editor's draft.
   */
  menu?: ReactNode;
};

/**
 * A gadget embedded in rich text as a framed card: a header band with the
 * gadget's icon, name, type, and an Open link, over a body of key facts.
 * Shows skeletons while the gadget loads and an explanation when the reader
 * cannot open it. Use it wherever a gadget embed node is drawn, such as a
 * comment being written or read.
 */
export function GadgetCard({ gadgetRef, menu }: Props): ReactNode {
  // Each type calls different hooks, so a type change in place remounts.
  return (
    <GadgetCardContent
      key={gadgetRef.gadgetType}
      gadgetRef={gadgetRef}
      menu={menu}
    />
  );
}
