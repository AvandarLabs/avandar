import { Popover, ScrollArea } from "@mantine/core";
import { CodeListPopoverContent } from "@/components/dataDictionaries/CodeListPopover/CodeListPopoverContent";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

/** How tall the code list grows before it scrolls. */
const CODE_LIST_MAX_HEIGHT = "calc(var(--mantine-spacing-xl) * 12)";

type Props = {
  dropdownRef: RefObject<HTMLDivElement | null>;
  label: string;
  codes: ColumnCodes.T;
  columnName: string;
  datasetId: Dataset.Id | undefined;
  popover: {
    onPointerEnter: () => void;
    onPointerLeave: () => void;
    onFocus: () => void;
    onBlur: () => void;
  };
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

/** Scrollable popover dropdown displaying a column's code list. */
export function CodeListPopoverDropdown({
  dropdownRef,
  label,
  codes,
  columnName,
  datasetId,
  popover,
  onKeyDown,
}: Readonly<Props>): ReactNode {
  return (
    <Popover.Dropdown
      ref={dropdownRef}
      aria-label={label}
      onMouseEnter={popover.onPointerEnter}
      onMouseLeave={popover.onPointerLeave}
      // Focus on the dropdown's links keeps it open like focus on the tag.
      onFocus={popover.onFocus}
      onBlur={popover.onBlur}
      onKeyDown={onKeyDown}
    >
      {/* The list scrolls, not the dropdown: an overflowing dropdown
          would clip the arrow drawn just outside its box. */}
      <ScrollArea.Autosize mah={CODE_LIST_MAX_HEIGHT} type="auto">
        <CodeListPopoverContent
          codes={codes}
          columnName={columnName}
          datasetId={datasetId}
        />
      </ScrollArea.Autosize>
    </Popover.Dropdown>
  );
}
