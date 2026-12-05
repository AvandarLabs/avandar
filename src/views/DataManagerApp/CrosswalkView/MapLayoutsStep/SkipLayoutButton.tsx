import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ReactNode } from "react";

type Props = {
  isReference: boolean;
  isSaving: boolean;
  onSkip: () => void;
};

/** Skip-dataset button shown in MapLayoutsFooter for non-reference layouts. */
export function SkipLayoutButton(props: Readonly<Props>): ReactNode {
  if (props.isReference) {
    return null;
  }
  return (
    <OfflineGated>
      <Button
        variant="subtle"
        color="neutral"
        disabled={props.isSaving}
        onClick={props.onSkip}
      >
        <Trans>Skip this dataset</Trans>
      </Button>
    </OfflineGated>
  );
}
