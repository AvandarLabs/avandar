import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ButtonProps } from "@mantine/core";
import type { ComponentPropsWithRef, ReactNode } from "react";

type Props = ButtonProps &
  ComponentPropsWithRef<"button"> & { isForBlock: boolean };

/**
 * The button that opens the list of fields. It passes on whatever the popover
 * gives the element it opens from.
 */
export function AddFilterTrigger({
  isForBlock,
  ...buttonProps
}: Readonly<Props>): ReactNode {
  return (
    <Button
      {...buttonProps}
      variant="subtle"
      size="sm"
      leftSection={<IconPlus size={14} aria-hidden />}
    >
      {isForBlock ? (
        <Trans>Only for this block</Trans>
      ) : (
        <Trans>Add page filter</Trans>
      )}
    </Button>
  );
}
