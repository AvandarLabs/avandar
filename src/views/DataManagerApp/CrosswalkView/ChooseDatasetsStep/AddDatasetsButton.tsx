import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onClick: () => void;
  isDisabled: boolean;
};

/** **Add datasets**, light, since Next is the step's primary action. */
export function AddDatasetsButton(props: Readonly<Props>): ReactNode {
  return (
    <Button
      variant="light"
      size="compact-sm"
      leftSection={<IconPlus size={14} aria-hidden />}
      onClick={props.onClick}
      disabled={props.isDisabled}
    >
      <Trans>Add datasets</Trans>
    </Button>
  );
}
