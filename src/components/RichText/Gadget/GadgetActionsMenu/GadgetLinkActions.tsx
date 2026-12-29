import { Menu } from "@mantine/core";
import { useState } from "react";
import { GadgetActionItems } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetActionItems";
import { GadgetChip } from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { GadgetAction } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;
  actions: readonly GadgetAction[];
};

/**
 * An editor's chip as a button that opens the actions on hover or click.
 * Only a click moves focus into the menu, so resting the pointer on a chip
 * never pulls focus away from someone typing.
 */
export function GadgetLinkActions({ gadgetRef, actions }: Props): ReactNode {
  const [isOpenedByClick, setIsOpenedByClick] = useState(false);
  return (
    <Menu
      trigger="click-hover"
      openDelay={300}
      closeDelay={150}
      position="bottom-start"
      shadow="md"
      withinPortal
      trapFocus={isOpenedByClick}
      onClose={() => {
        setIsOpenedByClick(false);
      }}
    >
      <Menu.Target>
        <GadgetChip
          gadgetRef={gadgetRef}
          isLinked={false}
          onClick={() => {
            setIsOpenedByClick(true);
          }}
        />
      </Menu.Target>
      <Menu.Dropdown>
        <GadgetActionItems actions={actions} />
      </Menu.Dropdown>
    </Menu>
  );
}
