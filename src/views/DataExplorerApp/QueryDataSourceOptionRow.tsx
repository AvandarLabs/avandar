import { Tooltip } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import { OfflineUnavailableTooltipLabel } from "@/components/offline/OfflineUnavailableTooltipLabel";
import type { ReactNode } from "react";

type Props = {
  label: string;
  isUnqueryableOffline: boolean;
};

/** Option row rendered inside QueryDataSourceSelect with an offline badge. */
export function QueryDataSourceOptionRow({
  label,
  isUnqueryableOffline,
}: Props): ReactNode {
  return (
    <Group justify="space-between" wrap="nowrap">
      <Text size="sm">{label}</Text>
      {isUnqueryableOffline ? (
        <Tooltip label={<OfflineUnavailableTooltipLabel />}>
          <Badge size="xs" color="red" variant="light">
            <Trans>Not offline</Trans>
          </Badge>
        </Tooltip>
      ) : null}
    </Group>
  );
}
