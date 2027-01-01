import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useMemo } from "react";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";
import { AllowanceNotice } from "@/views/DataManagerApp/FindLocationsModal/RunStep/AllowanceNotice";
import { planLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";
import { RunFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/RunFailureCallout";
import { RunPlanDescription } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunPlanDescription";
import { useStartLabel } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLabel";
import type { AgreedRunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { LocationsRunStarter } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

type Props = Readonly<{
  /** What the person agreed to. */
  summary: AgreedRunSummary;

  /**
   * From `useStartLocationsRun`, called by the component that shows the
   * pages, so going back does not forget a run that may have started.
   */
  starter: LocationsRunStarter;
  onBack: () => void;
}>;

/**
 * Page 4 of Find locations: what the run sends and uses, any limit that
 * shortens it, and the button that starts it and closes the window.
 */
export function RunStep({ summary, starter, onBack }: Props): JSX.Element {
  const { t } = useLingui();
  const { failure, isStarting } = starter;
  const remainingLookups = starter.remainingLookups ?? summary.remainingLookups;
  const plan = useMemo(() => {
    return planLocationsRun({ ...summary, remainingLookups });
  }, [summary, remainingLookups]);
  const startLabel = useStartLabel(plan);
  const hasAddressesToSend = plan.chainsToSend.length > 0;
  return (
    <Stack gap="md">
      <FindLocationsStepHeading>
        {t`Ready to find locations`}
      </FindLocationsStepHeading>
      {hasAddressesToSend ? <RunPlanDescription plan={plan} /> : null}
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
      <FindLocationsFooter onBack={onBack} isBackDisabled={isStarting}>
        <Button
          disabled={!hasAddressesToSend || starter.isRunUnaccountedFor}
          loading={isStarting}
          onClick={() => {
            starter.start(plan.chainsToSend);
          }}
        >
          {startLabel}
        </Button>
      </FindLocationsFooter>
    </Stack>
  );
}
