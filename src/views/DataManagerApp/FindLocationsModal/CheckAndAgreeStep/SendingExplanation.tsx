import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { SAMPLE_ADDRESS_COUNT } from "@/views/DataManagerApp/FindLocationsModal/findLocations.constants";

/** Says what is sent, to whom, and when, before the person agrees to it. */
export function SendingExplanation(): JSX.Element {
  const { t } = useLingui();
  const sampleCount = SAMPLE_ADDRESS_COUNT;
  return (
    <>
      <Text size="sm">
        {t`To find each location, the text of the chosen address columns is sent to Geoapify, an outside location service. No other column is sent.`}
      </Text>
      <Text size="sm">
        {t`Nothing is sent until you agree. Agreeing sends up to ${sampleCount} addresses for a preview. The rest are sent only when you start the run.`}
      </Text>
    </>
  );
}
