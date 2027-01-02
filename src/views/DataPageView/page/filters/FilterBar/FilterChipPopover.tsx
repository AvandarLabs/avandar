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
  const page = isOpen
    ? button.current?.closest<HTMLElement>("[data-reader-page]")
    : null;
  const pageWidth = page?.getBoundingClientRect().width;
  const boundary =
    pageWidth && pageWidth < 600
      ? page?.closest<HTMLElement>("[data-phone-view-scroll]") ?? page
      : undefined;
  const side = useRoomierSide({ target: button, isOpen, boundary });
  return (
    <FilterPopoverShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onEscape={popoverProps.onDone}
      label={label}
      position={`${side}-start`}
      boundary={boundary}
      width={boundary && pageWidth ? pageWidth - 32 : undefined}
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
