import { Popover } from "@mantine/core";
import { PictureMenuControls } from "./PictureMenuControls";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof PictureMenuControls> & {
  opened: boolean;
  onClose: () => void;
  children: ReactNode;
};

/** Provides the edits available for a picture already on a page. */
export function PictureMenu({
  opened,
  onClose,
  children,
  ...controls
}: Props): ReactNode {
  return (
    <Popover
      opened={opened}
      onChange={(value) => {
        if (!value) {
          onClose();
        }
      }}
      position="bottom-start"
      width={300}
      shadow="md"
      withinPortal
    >
      <Popover.Target>{children}</Popover.Target>
      <Popover.Dropdown
        data-picture-menu
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
            const trigger = event.currentTarget.getAttribute("aria-labelledby");
            if (trigger) {
              document.getElementById(trigger)?.focus();
            }
          }
        }}
      >
        <PictureMenuControls {...controls} />
      </Popover.Dropdown>
    </Popover>
  );
}
