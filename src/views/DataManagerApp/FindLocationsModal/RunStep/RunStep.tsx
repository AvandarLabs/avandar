import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useMemo } from "react";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";
import { AllowanceNotice } from "@/views/DataManagerApp/FindLocationsModal/RunStep/AllowanceNotice";
import { planLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";
import { RunFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/RunFailureCallout";
import { useRunFailureMessages } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/useRunFailureMessages";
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

  /** True once only a new agreement may start a run. */
  hasAgreementEnded: boolean;
  onBack: () => void;
}>;

/**
 * Page 4 of Find locations: what the run sends and uses, any limit that
 * shortens it, and the button that starts it and closes the window.
 */
export function RunStep(props: Props): JSX.Element {
  const { summary, starter, hasAgreementEnded, onBack } = props;
  const { t } = useLingui();
  const { failure, isStarting } = starter;
  const remainingLookups = starter.remainingLookups ?? summary.remainingLookups;
  const plan = useMemo(() => {
    return planLocationsRun({ ...summary, remainingLookups });
  }, [summary, remainingLookups]);
  const startLabel = useStartLabel(plan);
  const ended = useRunFailureMessages(startLabel).geocoding_settings_changed;
  // A refusal for the settings says so already, and a start under way has its
  // own answer coming.
  const showsEnded =
    hasAgreementEnded &&
    !isStarting &&
    failure?.kind !== "geocoding_settings_changed" &&
    failure?.kind !== "no_binding";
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
      {showsEnded ? <FindLocationsCallout {...ended} /> : null}
      <FindLocationsFooter onBack={onBack} isBackDisabled={isStarting}>
        <Button
          disabled={
            !hasAddressesToSend ||
            hasAgreementEnded ||
            starter.isRunUnaccountedFor
          }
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
