import { useLingui } from "@lingui/react/macro";
import { List, Stack, Text } from "@mantine/core";
import { PreviewResultDetails } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewResultDetails";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

type Props = Readonly<{ results: readonly PreviewResult[] }>;

/** The previewed addresses as sent, numbered to match the map's pins. */
export function PreviewResultList({ results }: Props): JSX.Element {
  const { t } = useLingui();
  return (
    <List
      type="ordered"
      aria-label={t`Previewed addresses`}
      size="sm"
      spacing="xs"
    >
      {results.map((result) => {
        return (
          <List.Item key={result.addressKey}>
            <Stack gap={0}>
              <Text size="sm">{result.sampleText}</Text>
              <PreviewResultDetails result={result} />
            </Stack>
          </List.Item>
        );
      })}
    </List>
  );
}
