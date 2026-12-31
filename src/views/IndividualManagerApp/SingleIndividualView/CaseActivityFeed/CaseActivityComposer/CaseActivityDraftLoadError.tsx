import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeed.module.css";
import type { ReactNode } from "react";

type Props = {
  onRetry: () => void;
};

/**
 * Takes the place of the box in `CaseActivityComposer` when the drafts on
 * this device cannot be read. An empty box would look as if there were no
 * draft, and whatever the member wrote in it would replace the stored one.
 */
export function CaseActivityDraftLoadError({
  onRetry,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Callout
      titleOrder={3}
      titleSize="sm"
      messageSize="sm"
      title={t`Could not check for an unsent update`}
      message={t`This device may still have an update that you started for this case. Try again before you write a new one. If it keeps failing, reload the page.`}
    >
      <Button
        variant="default"
        size="compact-sm"
        className={classes.retry}
        onClick={onRetry}
      >
        <Trans>Try again</Trans>
      </Button>
    </Callout>
  );
}
