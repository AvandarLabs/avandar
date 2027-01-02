import { useMergedRef } from "@mantine/hooks";
import { useRef } from "react";
import { FilterPopover } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopover";
import { FilterPopoverShell } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopoverShell";
import { useRoomierSide } from "@/views/DataPageView/page/filters/useRoomierSide/useRoomierSide";
import { FilterChipButton } from "./FilterChipButton";
import type { ComponentProps, ReactNode, Ref } from "react";

type Props = ComponentProps<typeof FilterPopover> & {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  isCompact: boolean;
  chipRef: Ref<HTMLButtonElement>;

  /** What the chip shows is chosen, as words. */
  value: string;
  children: ReactNode;
};

function _getReaderPlacement(button: HTMLButtonElement | null) {
  const page = button?.closest<HTMLElement>("article");
  const pageWidth = page?.getBoundingClientRect().width;
  if (!page || !pageWidth || pageWidth >= 600) {
    return {};
  }
  return {
    boundary:
      page.closest<HTMLElement>("[data-phone-view-scroll]") ?? undefined,
    width: pageWidth - 32,
  };
}

/** A filter's chip together with the popover it opens. */
export function FilterChipPopover({
  isOpen,
  onOpenChange,
  isCompact,
  chipRef,
  value,
  children,
  ...popoverProps
}: Readonly<Props>): ReactNode {
  const { id, label } = popoverProps.filter;
  const button = useRef<HTMLButtonElement>(null);
  const buttonRef = useMergedRef(chipRef, button);
  const { boundary, width } = _getReaderPlacement(
    isOpen ? button.current : null,
  );
  const side = useRoomierSide({ target: button, isOpen, boundary });
  return (
    <FilterPopoverShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onEscape={popoverProps.onDone}
      label={label}
      position={`${side}-start`}
      boundary={boundary}
      width={width}
      target={
        <FilterChipButton
          ref={buttonRef}
          isCompact={isCompact}
          isOpen={isOpen}
          onOpenChange={onOpenChange}
          aria-label={`${label}, ${value}`}
          data-filter-chip={id}
        >
          {children}
        </FilterChipButton>
      }
    >
      <FilterPopover {...popoverProps} />
    </FilterPopoverShell>
  );
}
