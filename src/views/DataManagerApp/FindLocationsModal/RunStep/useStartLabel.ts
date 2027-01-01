import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { LocationsRunPlan } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";

/**
 * The text of the button that starts the run, and the name messages use for
 * it. It gives a number when the lookups left cover only part of the run.
 */
export function useStartLabel(plan: LocationsRunPlan): string {
  const { t } = useLingui();
  const addressCount = plan.chainsToSend.length;
  return plan.isTrimmedByAllowance && addressCount > 0
    ? plural(addressCount, {
        one: "Find # location",
        other: "Find # locations",
      })
    : t`Find locations`;
}
