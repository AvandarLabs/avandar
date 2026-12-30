import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode, RefObject } from "react";

type Props = {
  retry: () => boolean;
  isDisabled: boolean;
  searchButtonRef: RefObject<HTMLButtonElement | null>;
};

/** Repeats a failed address search. */
export function AddressSearchRetryButton({
  retry,
  isDisabled,
  searchButtonRef,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Button
      type="button"
      variant="default"
      size="xs"
      disabled={isDisabled}
      onKeyDown={(event) => {
        // Holding Enter while offline must not search once back online.
        if (event.key === "Enter" && event.repeat) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        const wasFocused = document.activeElement === event.currentTarget;
        // This button unmounts when a retry starts. Keep keyboard focus
        // inside the popover by handing it to Search.
        if (retry() && wasFocused) {
          searchButtonRef.current?.focus();
        }
      }}
    >
      {t`Try again`}
    </Button>
  );
}
