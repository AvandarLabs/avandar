import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { ActionIcon, Popover, Stack, Text } from "@mantine/core";
import { IconEyeShare } from "@tabler/icons-react";
import { SharedDatasetItem } from "@/components/ChatPanel/SharedColumnsMenu/SharedDatasetItem";
import { useStopSharing } from "@/components/ChatPanel/SharedColumnsMenu/useStopSharing/useStopSharing";

/**
 * Lists the columns whose values the person shares with the AI, by dataset,
 * and lets them stop. Shows nothing while nothing is shared. Rendered in the
 * chat panel's header. `conversationId` is the open conversation, which is
 * not asked about a withdrawn column again.
 */
export function SharedColumnsMenu({
  conversationId,
}: Readonly<{ conversationId: string | undefined }>): React.ReactNode {
  const { t } = useLingui();
  const { sharedDatasets, stopSharing } = useStopSharing(conversationId);
  if (sharedDatasets.length === 0) {
    return null;
  }
  const label = t`Shared with the AI`;

  return (
    <Popover width={300} position="bottom-end" trapFocus returnFocus>
      <Popover.Target>
        <Tooltip label={label}>
          <ActionIcon
            variant="subtle"
            size="md"
            color="neutral"
            aria-label={label}
          >
            <IconEyeShare size={18} aria-hidden />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown aria-label={label}>
        <Stack gap="md">
          <Text size="sm">
            <Trans>The AI can read the values used in these columns.</Trans>
          </Text>
          {sharedDatasets.map((dataset) => {
            return (
              <SharedDatasetItem
                key={dataset.datasetId}
                dataset={dataset}
                onStopSharingClick={() => {
                  stopSharing(dataset.datasetId);
                }}
              />
            );
          })}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
