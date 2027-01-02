import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import { AllowanceNotice } from "@/views/DataManagerApp/FindLocationsModal/RunStep/AllowanceNotice";
import { RunFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/RunFailureCallout";
import type { planLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";
import type { useRunFailureMessages } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/useRunFailureMessages";
import type { LocationsRunStarter } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

type Props = Readonly<{
  plan: ReturnType<typeof planLocationsRun>;
  remainingLookups: Parameters<typeof AllowanceNotice>[0]["remainingLookups"];
  startLabel: string;

  /** Shown once the agreement has ended. */
  endedNotice:
    | ReturnType<typeof useRunFailureMessages>["geocoding_settings_changed"]
    | undefined;
  starter: LocationsRunStarter;
}>;

/** The allowance limit, a failed start and an ended agreement. */
export function RunStepNotices({
  plan,
  remainingLookups,
  startLabel,
  endedNotice,
  starter,
}: Props): JSX.Element {
  const { failure } = starter;
  return (
    <>
      {plan.isTrimmedByAllowance && failure?.kind !== "allowance_exceeded" ? (
        <AllowanceNotice remainingLookups={remainingLookups} />
      ) : null}
      {failure === undefined ? null : (
        <RunFailureCallout
          failure={failure}
          startLabel={startLabel}
          isCheckingRunningJobs={starter.isCheckingRunningJobs}
          onCheckRunningJobs={starter.checkRunningJobs}
        />
      )}
      {endedNotice === undefined ? null : (
        <FindLocationsCallout {...endedNotice} />
      )}
    </>
  );
}
