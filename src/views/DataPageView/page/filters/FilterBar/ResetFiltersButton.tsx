import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { FilterBarProps } from "./FilterBar.types";
import type { ReactNode } from "react";

type Props = NonNullable<FilterBarProps["reset"]> & {
  announceReset: (label: "clear" | "reset") => void;
};

/** "Clear filters" or "Reset", which undoes the choices made. */
export function ResetFiltersButton({
  label,
  onReset,
  announceReset,
}: Readonly<Props>): ReactNode {
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="sm"
      onClick={(event) => {
        // This button goes away with what it resets.
        event.currentTarget.parentElement
          ?.querySelector<HTMLElement>("[data-filter-chip]")
          ?.focus();
        announceReset(label);
        onReset();
      }}
    >
      {label === "clear" ? <Trans>Clear filters</Trans> : <Trans>Reset</Trans>}
    </Button>
  );
}
