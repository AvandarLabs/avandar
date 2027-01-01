import { plural } from "@lingui/core/macro";
import { Button } from "@mantine/core";
import { flushSync } from "react-dom";
import type { ReactNode } from "react";

type Props = {
  hiddenCount: number;

  /** The first chip that is not shown, which then takes focus. */
  firstHiddenId: string | undefined;
  onExpand: () => void;
};

/** "3 more", which shows the chips that did not fit. */
export function ShowMoreFiltersButton({
  hiddenCount,
  firstHiddenId,
  onExpand,
}: Readonly<Props>): ReactNode {
  const hiddenLabel = plural(hiddenCount, { other: "# more" });
  return (
    <Button
      variant="default"
      size="sm"
      onClick={(event) => {
        const bar = event.currentTarget.parentElement;
        // The chips must be there before one of them can take focus.
        flushSync(onExpand);
        bar
          ?.querySelector<HTMLElement>(`[data-filter-chip="${firstHiddenId}"]`)
          ?.focus();
      }}
    >
      {hiddenLabel}
    </Button>
  );
}
