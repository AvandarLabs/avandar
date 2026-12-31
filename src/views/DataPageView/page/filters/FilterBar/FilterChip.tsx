import { useLingui } from "@lingui/react/macro";
import { Box, Text, VisuallyHidden } from "@mantine/core";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest";
import { ChoosableFilterChip } from "./ChoosableFilterChip";
import css from "./FilterChip.module.css";
import { FilterValueText } from "./FilterValueText";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
  /** What the chip reads, which can trail what is chosen. */
  saidTest: FilterTest | undefined;
  data: GadgetDataSource;
  /** Absent where nothing can be chosen: the chip only says what is. */
  onChoose?: (test: FilterTest | undefined) => void;
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: () => void;
  };
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** 24px high, for a chip that belongs to one block. */
  isCompact?: boolean;
};

/** One filter: its name, what it keeps, and a popover to choose. */
export function FilterChip({
  onChoose,
  isCompact = false,
  saidTest,
  ...chipProps
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const { filter } = chipProps;
  const value = describeFilterTest({ test: saidTest, i18n });
  const contents = (
    <>
      <Text span inherit className={css.filterChipName} title={filter.label}>
        {filter.label}
      </Text>
      <VisuallyHidden>, </VisuallyHidden>
      <FilterValueText text={value} isInUse={!!saidTest} />
    </>
  );

  if (!onChoose) {
    return (
      <Box
        className={css.filterChipStatic}
        data-compact={isCompact || undefined}
        data-filter-chip={filter.id}
        tabIndex={-1}
      >
        {contents}
      </Box>
    );
  }
  return (
    <ChoosableFilterChip
      {...chipProps}
      onChoose={onChoose}
      isCompact={isCompact}
      value={value}
    >
      {contents}
    </ChoosableFilterChip>
  );
}
