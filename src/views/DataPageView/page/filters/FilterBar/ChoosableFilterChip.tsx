import { Box } from "@mantine/core";
import { useRef } from "react";
import css from "./ChoosableFilterChip.module.css";
import { ClearFilterButton } from "./ClearFilterButton";
import { FilterChipPopover } from "./FilterChipPopover";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof FilterChipPopover>,
  "chipRef" | "onDone"
>;

/** A chip that can be chosen from, and cleared while it is in use. */
export function ChoosableFilterChip({
  filter,
  test,
  isCompact,
  onChoose,
  onOpenChange,
  ...popoverProps
}: Readonly<Props>): ReactNode {
  const chip = useRef<HTMLButtonElement>(null);
  const close = () => {
    onOpenChange(false);
    chip.current?.focus();
  };
  return (
    <Box
      className={css.choosableFilterChip}
      data-compact={isCompact || undefined}
      data-choosable-filter-chip
      data-in-use={test ? true : undefined}
    >
      <FilterChipPopover
        {...popoverProps}
        filter={filter}
        test={test}
        isCompact={isCompact}
        onChoose={onChoose}
        onOpenChange={onOpenChange}
        chipRef={chip}
        onDone={close}
      />
      {test ? (
        <ClearFilterButton
          label={filter.label}
          isCompact={isCompact}
          onClear={() => {
            onChoose(undefined);
            chip.current?.focus();
          }}
        />
      ) : null}
    </Box>
  );
}
