import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { List, Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { firstLookupText } from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookupHelpers";
import { SAMPLE_ADDRESS_COUNT } from "@/views/DataManagerApp/FindLocationsModal/findLocations.constants";
import type { RunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{ summary: RunSummary }>;

/** Five texts exactly as they would be sent, and how many rows share each. */
export function SampleAddressList({ summary }: Props): JSX.Element {
  const { t } = useLingui();
  const labelId = useId();
  const sampleChains = summary.chains.slice(0, SAMPLE_ADDRESS_COUNT);
  return (
    <Stack gap={4}>
      <Text id={labelId} size="sm" fw={500}>
        {t`Examples of what is sent`}
      </Text>
      <List aria-labelledby={labelId} size="sm" spacing={2}>
        {sampleChains.map((chain) => {
          const rowCount = summary.rowCountByAddressKey[chain.addressKey] ?? 0;
          return (
            <List.Item key={chain.addressKey}>
              <Text span size="sm">
                {firstLookupText(chain)}
              </Text>{" "}
              <Text span size="xs" c="dimmed">
                {plural(rowCount, { one: "(# row)", other: "(# rows)" })}
              </Text>
            </List.Item>
          );
        })}
      </List>
    </Stack>
  );
}
