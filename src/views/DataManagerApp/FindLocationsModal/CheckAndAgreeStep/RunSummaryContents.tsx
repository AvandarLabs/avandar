import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { ChainsRefusalCallout } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/ChainsRefusalCallout";
import { RunSummaryFacts } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/RunSummaryFacts";
import { SampleAddressList } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/SampleAddressList";
import type { RunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{ summary: RunSummary }>;

/** The counts and samples, or why there is nothing to send. */
export function RunSummaryContents({ summary }: Props): JSX.Element {
  const { t } = useLingui();
  if (summary.distinctAddressCount === 0) {
    return (
      <Text size="sm">
        {t`The chosen columns hold no addresses. Go back and choose other columns.`}
      </Text>
    );
  }
  if (summary.addressesToFindCount === 0) {
    return (
      <Text size="sm">
        {t`Every address in this dataset has already been looked up. To look them up differently, go back and change the columns or the country.`}
      </Text>
    );
  }
  const { chainsRefusal } = summary;
  return (
    <>
      <RunSummaryFacts summary={summary} />
      {chainsRefusal === undefined ? (
        <SampleAddressList summary={summary} />
      ) : (
        <ChainsRefusalCallout refusal={chainsRefusal} />
      )}
    </>
  );
}
