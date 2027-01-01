import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

type Props = Readonly<{
  /** Whether a run that did start would now show its progress. */
  didRefreshRunningJobs: boolean;

  /** The text of the button that starts the run. */
  startLabel: string;
  isChecking: boolean;

  /** Looks for the run again. */
  onCheck: () => void;
}>;

/**
 * Says that the run may have started. Until the running jobs were read, it
 * offers to look again, because nothing else would show the run.
 */
export function UnconfirmedStartCallout(props: Props): JSX.Element {
  const { didRefreshRunningJobs, isChecking, onCheck, startLabel } = props;
  const { t } = useLingui();
  const title = t`We could not confirm that the run started`;
  if (didRefreshRunningJobs) {
    return (
      <FindLocationsCallout
        title={title}
        message={t`It may have started. If it did, its progress shows at the bottom left of the page, behind this window. If nothing shows there, select ${startLabel} again. A dataset never has two runs at once.`}
      />
    );
  }
  return (
    <FindLocationsCallout
      title={title}
      message={t`It may have started, and we could not look for it. Check your internet connection, then select Check again before starting another run.`}
    >
      <Button
        variant="default"
        size="compact-sm"
        w="fit-content"
        loading={isChecking}
        onClick={onCheck}
      >
        {t`Check again`}
      </Button>
    </FindLocationsCallout>
  );
}
