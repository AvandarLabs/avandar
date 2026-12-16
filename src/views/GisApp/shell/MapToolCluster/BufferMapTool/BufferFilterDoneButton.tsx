import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode } from "react";

type Props = { onDone: () => void; autoFocus?: boolean };

/** Closes the buffer filter step without filtering anything. */
export function BufferFilterDoneButton({
  onDone,
  autoFocus = false,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Button
      size="compact-sm"
      variant="subtle"
      color="neutral"
      autoFocus={autoFocus}
      onClick={onDone}
    >
      {t`Done`}
    </Button>
  );
}
