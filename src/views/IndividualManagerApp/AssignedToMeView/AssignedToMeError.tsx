import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  onRetry: () => unknown;
};

/** The failure copy, with a button that asks for the first page again. */
export function AssignedToMeError({ onRetry }: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Callout
      title={t`These records failed to load`}
      message={t`Try again in a moment, or reach out to support if it keeps happening.`}
    >
      <Button
        variant="default"
        size="compact-sm"
        w="fit-content"
        onClick={onRetry}
      >
        <Trans>Try again</Trans>
      </Button>
    </Callout>
  );
}
