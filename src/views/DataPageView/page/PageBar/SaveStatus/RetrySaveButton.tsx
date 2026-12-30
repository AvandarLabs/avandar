import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, VisuallyHidden } from "@mantine/core";
import { useId } from "react";
import type { ReactNode } from "react";

/** Offers a retry and describes the save failure when available. */
export function RetrySaveButton(
  props: Readonly<{ failureReason: string | undefined; onRetry: () => void }>,
): ReactNode {
  const { failureReason, onRetry } = props;
  const { t } = useLingui();
  const reasonId = useId();
  return (
    <>
      <Tooltip label={failureReason} disabled={failureReason === undefined}>
        <Button
          variant="subtle"
          color="neutral"
          size="compact-sm"
          aria-describedby={failureReason === undefined ? undefined : reasonId}
          onClick={onRetry}
        >{t`Try again`}</Button>
      </Tooltip>
      {failureReason === undefined ? null : (
        <VisuallyHidden id={reasonId}>{failureReason}</VisuallyHidden>
      )}
    </>
  );
}
