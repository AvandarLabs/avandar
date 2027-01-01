import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { MAX_CHAINS_PER_JOB } from "$/utils/geocoding/geocoding.constants";
import type { LocationsRunPlan } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";

type Props = Readonly<{ plan: LocationsRunPlan }>;

/**
 * How many addresses the run looks up, how many lookups it uses, and what
 * happens after it starts.
 */
export function RunPlanDescription({ plan }: Props): JSX.Element {
  const { t, i18n } = useLingui();
  const maxAddressCount = i18n.number(MAX_CHAINS_PER_JOB);
  return (
    <Stack gap={4}>
      <Text size="sm">
        {plural(plan.chainsToSend.length, {
          one: "This run looks up # address.",
          other: "This run looks up # addresses.",
        })}{" "}
        {plural(plan.lookupCount, {
          one: "It uses # lookup.",
          other: "It uses # lookups.",
        })}
      </Text>
      {/* Another run finds the rest only while there are lookups for it. */}
      {plan.isCappedAtMaximum && !plan.isTrimmedByAllowance ? (
        <Text size="sm">
          {t`One run looks up at most ${maxAddressCount} addresses. Start another run after this one to find the rest.`}
        </Text>
      ) : null}
      <Text size="sm" c="dimmed">
        {t`This window closes when the run starts. You can keep working, and the new columns fill in when it finishes.`}
      </Text>
    </Stack>
  );
}
