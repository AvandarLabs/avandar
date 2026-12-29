import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeed.module.css";
import type { ReactNode } from "react";

type Props = {
  isRetrying: boolean;
  onRetry: () => void;
};

/**
 * Error callout with a retry action shown by `CaseActivityFeedContent` when
 * the activity feed fails to load.
 */
export function CaseActivityFeedLoadError({
  isRetrying,
  onRetry,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Callout
      title={t`The activity for this case failed to load`}
      message={t`Try again in a moment, or reach out to support if it keeps happening.`}
    >
      <Button
        variant="default"
        size="compact-sm"
        className={classes.retry}
        loading={isRetrying}
        onClick={onRetry}
      >
        <Trans>Try again</Trans>
      </Button>
    </Callout>
  );
}
