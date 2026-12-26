import { GadgetChipContent } from "@/components/RichText/Gadget/GadgetChip/GadgetChipContent";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ComponentPropsWithRef, ReactNode } from "react";

export { UnknownGadgetChip } from "@/components/RichText/Gadget/GadgetChip/UnknownGadgetChip";

/** Props for the chip's button, such as a menu's trigger props and ref. */
type ChipButtonProps = Omit<
  ComponentPropsWithRef<"button">,
  "children" | "className" | "type"
>;

type Props = {
  gadgetRef: Gadget.Ref;

  /**
   * Whether the chip links to the gadget. An editor passes `false` so a
   * click never leaves the draft: the chip is then a button, which takes
   * `ChipButtonProps`. Defaults to `true`.
   */
  isLinked?: boolean;
} & ChipButtonProps;

/**
 * An inline reference to a gadget inside rich text: the gadget's icon and
 * name, linking to it. Shows a skeleton while the gadget loads and a locked
 * "Unavailable" chip when the reader cannot open it. Use it wherever a
 * gadget link node is drawn, such as a comment being written or read.
 */
export function GadgetChip({ gadgetRef, ...props }: Props): ReactNode {
  // Each type calls different hooks, so a type change in place remounts.
  return (
    <GadgetChipContent
      key={gadgetRef.gadgetType}
      gadgetRef={gadgetRef}
      {...props}
    />
  );
}
