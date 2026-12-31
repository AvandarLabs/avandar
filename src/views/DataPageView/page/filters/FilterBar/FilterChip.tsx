import { useLingui } from "@lingui/react/macro";
import {
  ActionIcon,
  Box,
  Button,
  Popover,
  Text,
  VisuallyHidden,
} from "@mantine/core";
import { IconChevronDown, IconX } from "@tabler/icons-react";
import { useRef } from "react";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest/describeFilterTest";
import { FilterPopover } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopover";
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
    return <Box className={css.staticChip}>{contents}</Box>;
  }
  return (
    <Box className={css.chip} data-in-use={test ? true : undefined}>
      <Popover
        opened={isOpen}
        onChange={onOpenChange}
        position="bottom-start"
        middlewares={{ flip: true, shift: { padding: 16 } }}
        trapFocus
        closeOnEscape={false}
        returnFocus={false}
      >
        <Popover.Target>
          <Button
            ref={chip}
            variant="default"
            size="sm"
            className={css.chipButton}
            classNames={{ label: css.chipLabel }}
            aria-label={`${label}, ${value}`}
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
        </Popover.Target>
        <Popover.Dropdown
          className={css.dropdown}
          aria-label={label}
          onKeyDownCapture={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              onOpenChange(false);
              chip.current?.focus();
            }
          }}
        >
          <FilterPopover
            filter={filter}
            test={test}
            data={data}
            onChoose={onChoose}
            editing={editing}
            onDone={() => {
              onOpenChange(false);
              chip.current?.focus();
            }}
          />
        </Popover.Dropdown>
      </Popover>
      {test ? (
        <ActionIcon
          variant="subtle"
          color="neutral"
          size="sm"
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
