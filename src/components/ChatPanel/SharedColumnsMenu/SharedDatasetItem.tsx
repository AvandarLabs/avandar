import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import type { SharedDataset } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

/**
 * One dataset's shared columns, with the button that withdraws them. A row
 * of `SharedColumnsMenu`.
 */
export function SharedDatasetItem({
  dataset,
  onStopSharingClick,
}: Readonly<{
  dataset: SharedDataset;
  onStopSharingClick: () => void;
}>): React.ReactNode {
  const { t } = useLingui();
  const { datasetName, columnNames } = dataset;
  return (
    <Stack gap="xxs" align="flex-start">
      <Text size="sm" fw={500} dir="auto">
        {datasetName}
      </Text>
      <Text size="sm" c="neutral.7" dir="auto">
        {columnNames.join(", ")}
      </Text>
      <Button
        variant="default"
        size="xs"
        onClick={onStopSharingClick}
        aria-label={t`Stop sharing ${datasetName}`}
      >
        <Trans>Stop sharing</Trans>
      </Button>
    </Stack>
  );
}
