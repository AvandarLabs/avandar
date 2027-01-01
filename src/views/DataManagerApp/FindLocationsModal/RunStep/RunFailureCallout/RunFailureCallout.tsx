import { ChainsRefusalCallout } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/ChainsRefusalCallout";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import { AllowanceRefusalCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/AllowanceRefusalCallout";
import { UnconfirmedStartCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/UnconfirmedStartCallout";
import { useRunFailureMessages } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/useRunFailureMessages";
import type { RunStartFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

type Props = Readonly<{
  failure: RunStartFailure;

  /** The text of the button that starts the run, so a message can name it. */
  startLabel: string;
  isCheckingRunningJobs: boolean;
  onCheckRunningJobs: () => void;
}>;

/**
 * Why the last press of the run page's button did not close the window, and
 * what to do about it. Each reason has its own words, and only the one where
 * a run may have started offers a button.
 */
export function RunFailureCallout(props: Props): JSX.Element {
  const { failure, startLabel } = props;
  const messages = useRunFailureMessages(startLabel);
  if (failure.kind === "unknown") {
    return (
      <UnconfirmedStartCallout
        didRefreshRunningJobs={failure.didRefreshRunningJobs}
        startLabel={startLabel}
        isChecking={props.isCheckingRunningJobs}
        onCheck={props.onCheckRunningJobs}
      />
    );
  }
  if (failure.kind === "allowance_exceeded") {
    return (
      <AllowanceRefusalCallout
        remainingLookups={failure.remainingLookups}
        startLabel={startLabel}
      />
    );
  }
  if (
    failure.kind === "chains_invalid" ||
    failure.kind === "too_many_addresses"
  ) {
    return <ChainsRefusalCallout refusal={failure.kind} />;
  }
  const { message, title } = messages[failure.kind];
  return <FindLocationsCallout title={title} message={message} />;
}
