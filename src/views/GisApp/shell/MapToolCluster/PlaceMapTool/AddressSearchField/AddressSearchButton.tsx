import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode, Ref } from "react";

type Props = {
  submit: () => void;
  isBlocked: boolean;
  searchButtonRef: Ref<HTMLButtonElement>;
};

/** The deliberate Search action beside the address input. */
export function AddressSearchButton({
  submit,
  isBlocked,
  searchButtonRef,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Button
      ref={searchButtonRef}
      type="button"
      size="xs"
      // A native disabled button drops focus out of the popover, which
      // then ignores Escape. `submit` ignores presses while blocked.
      data-disabled={isBlocked}
      onKeyDown={(event) => {
        // Holding Enter must not search again once this search finishes.
        if (event.key === "Enter" && event.repeat) {
          event.preventDefault();
        }
      }}
      onClick={submit}
    >
      {t`Search`}
    </Button>
  );
}
