import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Box, Button, Text, VisuallyHidden } from "@mantine/core";
import { IconChevronDown, IconX } from "@tabler/icons-react";
import { useRef } from "react";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest/describeFilterTest";
import { FilterPopover } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopover";
import { FilterPopoverShell } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopoverShell";
import css from "./FilterBar.module.css";
import { FilterValueText } from "./FilterValueText";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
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
  filter,
  test,
  data,
  onChoose,
  editing,
  isOpen,
  onOpenChange,
  isCompact = false,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const chip = useRef<HTMLButtonElement>(null);
  const { label } = filter;
  const value = describeFilterTest({ test, i18n });
  const contents = (
    <>
      <Text span inherit className={css.label}>
        {label}
      </Text>
      <VisuallyHidden>, </VisuallyHidden>
      <FilterValueText text={value} isInUse={!!test} />
    </>
  );

  if (!onChoose) {
    return (
      <Box
        className={css.staticChip}
        data-compact={isCompact || undefined}
        data-filter-chip={filter.id}
        tabIndex={-1}
      >
        {contents}
      </Box>
    );
  }
  const close = () => {
    onOpenChange(false);
    chip.current?.focus();
  };
  return (
    <Box
      className={css.chip}
      data-compact={isCompact || undefined}
      data-in-use={test ? true : undefined}
    >
      <FilterPopoverShell
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onEscape={close}
        label={label}
        target={
          <Button
            ref={chip}
            variant="default"
            size={isCompact ? "compact-xs" : "sm"}
            h={isCompact ? 24 : undefined}
            className={css.chipButton}
            classNames={{ label: css.chipLabel }}
            aria-label={`${label}, ${value}`}
            data-filter-chip={filter.id}
            rightSection={<IconChevronDown size={14} aria-hidden />}
            onClick={() => {
              onOpenChange(!isOpen);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                onOpenChange(true);
              }
            }}
          >
            {contents}
          </Button>
        }
      >
        <FilterPopover
          filter={filter}
          test={test}
          data={data}
          onChoose={onChoose}
          editing={editing}
          onDone={close}
        />
      </FilterPopoverShell>
      {test ? (
        <ActionIcon
          variant="subtle"
          color="neutral"
          size={isCompact ? "xs" : "sm"}
          className={css.clear}
          aria-label={t`Clear ${label}`}
          onClick={() => {
            onChoose(undefined);
            chip.current?.focus();
          }}
        >
          <IconX size={14} aria-hidden />
        </ActionIcon>
      ) : null}
    </Box>
  );
}
