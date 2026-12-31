import { Box } from "@mantine/core";
import { useRef } from "react";
import { ClearFilterButton } from "./ClearFilterButton";
import css from "./FilterBar.module.css";
import { FilterChipPopover } from "./FilterChipPopover";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof FilterChipPopover>,
  "chipRef" | "onDone"
>;

/** A chip that can be chosen from, and cleared while it is in use. */
export function ChoosableFilterChip(props: Readonly<Props>): ReactNode {
  const { filter, test, isCompact, onChoose, onOpenChange } = props;
  const chip = useRef<HTMLButtonElement>(null);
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
      <FilterChipPopover {...props} chipRef={chip} onDone={close} />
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
